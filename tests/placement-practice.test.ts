import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import React, { type ReactElement } from "react";
import Home from "../src/app/page";
import { PlacementTest } from "../src/components/PlacementTest";
import { practiceCorpus } from "../src/data/practiceCorpus";
import {
  PLACEMENT_STORAGE_KEY,
  placementQuestionBank,
  placementRank,
  stageSize,
} from "../src/lib/placement";
import {
  evaluateRankProgress,
  getGrammarPointsForRank,
} from "../src/lib/progression";

type Element = ReactElement<{
  children?: unknown;
  "aria-label"?: string;
  className?: string;
  role?: string;
  lang?: string;
  disabled?: boolean;
  onClick?: () => void | Promise<void>;
  onChange?: (event: {
    target: { value: string; selectionStart: number };
  }) => void;
}>;

function elements(node: unknown): Element[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!React.isValidElement<Element["props"]>(node)) return [];
  return [node, ...elements(node.props.children)];
}

function textContent(node: unknown): string {
  if (Array.isArray(node)) return node.map(textContent).join("");
  if (React.isValidElement<Element["props"]>(node))
    return textContent(node.props.children);
  return typeof node === "string" ? node : "";
}

// Render the page and its placement dialog without a browser. Keep hook values
// across clicks, running the page's mount effects once.
async function mount(t: TestContext, storage: Map<string, string>) {
  const slots: unknown[] = [];
  let cursor = 0;
  const effects: (() => void)[] = [];
  let mounted = false;
  t.mock.method(React, "useState", (initial: unknown) => {
    const i = cursor++;
    if (i === slots.length)
      slots.push(typeof initial === "function" ? initial() : initial);
    return [slots[i], (value: unknown) => (slots[i] = value)];
  });
  t.mock.method(
    React,
    "useRef",
    (current: unknown) => (slots[cursor++] ??= { current }),
  );
  t.mock.method(React, "useEffect", (effect: () => void) => {
    if (!mounted) effects.push(effect);
  });
  for (const [key, value] of Object.entries({
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    },
    window: { matchMedia: () => ({ matches: false }), addEventListener() {} },
  })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  function render() {
    cursor = 0;
    const tree = elements(Home());
    const dialog = tree.find((el) => el.type === PlacementTest);
    if (
      React.isValidElement<React.ComponentProps<typeof PlacementTest>>(dialog)
    )
      tree.push(...elements(PlacementTest(dialog.props)));
    slots.length = cursor;
    mounted = true;
    return tree;
  }
  function click(label: string) {
    const el = render().find(
      (node) =>
        node.type === "button" &&
        (node.props["aria-label"] ?? textContent(node)) === label,
    );
    assert.ok(el?.props.onClick && !el.props.disabled, label);
    return el.props.onClick();
  }
  render();
  effects.forEach((effect) => effect());
  await new Promise<void>((resolve) => setImmediate(resolve));
  return { render, click };
}

test("closing placement without saving keeps the current exercise", async (t) => {
  const fetch = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(null, { status: 401 }),
  );
  const storage = new Map([[PLACEMENT_STORAGE_KEY, '{"level":55}']]);
  const { render, click } = await mount(t, storage);
  const prompt = () => render().find((el) => el.props.className === "prompt");
  const before = prompt()?.props.children;
  assert.ok(before);
  await click("Placement test");
  const dialog = render().find((el) => el.type === PlacementTest);
  assert.ok(
    React.isValidElement<React.ComponentProps<typeof PlacementTest>>(dialog),
  );
  dialog.props.onClose();
  assert.ok(!render().some((el) => el.type === PlacementTest));
  assert.equal(prompt()?.props.children, before);
  assert.equal(storage.get(PLACEMENT_STORAGE_KEY), '{"level":55}');
  assert.equal(fetch.mock.callCount(), 1);
});

const mastered = getGrammarPointsForRank("N5")
  .slice(0, 10)
  .map((point) => ({
    grammarPointId: point.id,
    name: point.name,
    jlptLevel: point.jlptLevel,
    masteryLevel: 80,
    accuracy: 1,
    attempts: 10,
    lastPracticed: new Date(0),
    band: "mastered" as const,
  }));

for (const scenario of ["en-to-jp", "jp-to-en", "guest", "retry"] as const) {
  test(`Start practicing uses the saved rank immediately (${scenario})`, async (t) => {
    const guest = scenario === "guest";
    const reading = scenario === "jp-to-en";
    // Start at N3 so using either the previous rank or the raw N5 result fails.
    const storage = new Map([[PLACEMENT_STORAGE_KEY, '{"level":55}']]);
    let placementLevel = 55;
    const saves: number[] = [];
    const generations: { translationDirection: string; userLevel: number }[] = [];
    const corrections: unknown[] = [];
    const requests: string[] = [];
    t.mock.method(
      globalThis,
      "fetch",
      async (path: string, init: RequestInit) => {
        requests.push(path);
        if (path === "/api/user-stats") {
          if (guest) return new Response(null, { status: 401 });
          const { rank } = evaluateRankProgress(
            mastered,
            placementRank(placementLevel),
          );
          return Response.json({
            rank,
            placementLevel,
            totalAttempts: 10,
            totalXP: 100,
          });
        }
        const body = JSON.parse(String(init.body));
        if (path === "/api/generate-sentence") {
          generations.push(body);
          return new Response(null, { status: 503 });
        }
        if (path === "/api/placement") {
          assert.deepEqual(body, {
            stage: 0,
            answers: ["I stayed home.", null, null, null],
          });
          return Response.json(
            placementQuestionBank.slice(0, stageSize).map((q, i) => ({
              questionId: q.id,
              isCorrect: false,
              skipped: i > 0,
              example: "Example answer",
            })),
          );
        }
        if (path === "/api/user/profile" && init.method === "PATCH") {
          saves.push(body.placementLevel);
          if (scenario === "retry" && saves.length === 1)
            return new Response(null, { status: 503 });
          placementLevel = body.placementLevel;
          return new Response(null, { status: 204 });
        }
        if (path === "/api/correct-translation")
          corrections.push(body.grammarPointsUsed);
        return new Response(null, { status: 503 });
      },
    );
    const { render, click } = await mount(t, storage);
    if (reading)
      await click("Switch translation direction (currently English to Japanese)");
    await click("Placement test");
    const input = render().find(
      (el) => el.props["aria-label"] === "Your placement translation",
    );
    assert.ok(input?.props.onChange);
    input.props.onChange({
      target: { value: "I stayed home.", selectionStart: 14 },
    });
    await click("Next");
    for (let i = 1; i < stageSize; i++) await click("I don’t know");
    assert.equal(
      requests.filter((path) => path === "/api/placement").length,
      1,
    );
    assert.deepEqual(corrections, []);
    await click("Start practicing");
    if (scenario === "retry") {
      assert.ok(render().some((el) => el.props.role === "alert"));
      assert.equal(
        requests.filter((path) => path === "/api/placement").length,
        1,
      );
      await click("Start practicing");
    }
    const page = render();
    assert.ok(!page.some((el) => el.type === PlacementTest));
    if (guest) {
      assert.deepEqual(generations, []);
      assert.deepEqual(saves, []);
      const saved = JSON.parse(storage.get(PLACEMENT_STORAGE_KEY)!);
      assert.equal(saved.level, 20);
      assert.equal(placementRank(saved.level), "N5");
    } else {
      assert.equal(generations.length, reading ? 3 : 2);
      assert.deepEqual(generations.at(-1), {
        translationDirection: reading ? "jp-to-en" : "en-to-jp",
        userLevel: 40,
      });
      assert.equal(saves.length, scenario === "retry" ? 2 : 1);
      assert.ok(saves.every((level) => level === placementLevel));
      assert.equal(placementLevel, 20);
      assert.equal(placementRank(placementLevel), "N5");
      const account = page.find((el) => el.props.className === "account");
      assert.match(textContent(account), /N4/);
    }
    const expected = practiceCorpus.find(
      (item) => item.id === (guest ? "n5-1" : "n4-1"),
    );
    assert.ok(expected);
    const prompt = page.find((el) => el.props.className === "prompt");
    assert.equal(
      prompt?.props.children,
      reading ? expected.japanese : expected.english[0],
    );
    assert.equal(prompt?.props.lang, reading ? "ja" : "en");
    const value = reading ? expected.english[0] : expected.japanese;
    page.find((el) => el.type === "textarea")!.props.onChange!({
      target: { value, selectionStart: value.length },
    });
    await click("Check answer");
    assert.deepEqual(corrections, [expected.grammarPointsUsed]);
  });
}
