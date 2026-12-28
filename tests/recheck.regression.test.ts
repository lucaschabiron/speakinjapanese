import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";
import { practiceCorpus } from "../src/data/practiceCorpus";
import {
  computeAttemptXP,
  evaluateRankProgress,
  getGrammarPointsForRank,
  getMasteryBand,
  masteryDeltaFromAccuracy,
} from "../src/lib/progression";
import React from "react";
import Home from "../src/app/page";
import type { UserStats } from "../src/components/ProfileModal";
import type { Result } from "../src/components/Review";

type Props = {
  className?: string;
  children?: React.ReactNode;
  stats?: UserStats;
  result?: Result;
  value?: string;
  disabled?: boolean;
  onClose?: () => void;
  onClick?: () => void | Promise<void>;
  onChange?: (event: { target: { value: string; selectionStart: number } }) => void;
  onKeyDown?: (event: Partial<KeyboardEvent> & {
    nativeEvent: { isComposing: boolean };
  }) => void;
};

// Keep this test runnable against the original Home without any new test utilities.
function mount(t: TestContext) {
  const slots: unknown[] = [];
  let cursor = 0;
  function state(initial: unknown) {
    const index = cursor++;
    if (!(index in slots))
      slots[index] = typeof initial === "function" ? initial() : initial;
    return [slots[index], (value: unknown) => (slots[index] = value)];
  }
  const effects: React.EffectCallback[] = [];
  t.mock.method(React, "useState", state);
  t.mock.method(React, "useRef", (current: unknown) => state({ current })[0]);
  t.mock.method(React, "useEffect", (effect: React.EffectCallback) => {
    effects.push(effect);
  });
  const globals = {
    localStorage: {
      getItem: (key: string) => key === "sj-direction" ? "jp-to-en" : null,
    },
    window: { addEventListener() {} },
    requestAnimationFrame: (callback: () => void) => callback(),
  };
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  function render() {
    cursor = 0;
    effects.length = 0;
    const elements: Props[] = [];
    function visit(node: React.ReactNode) {
      if (!React.isValidElement<Props>(node)) return;
      elements.push(node.props);
      React.Children.forEach(node.props.children, visit);
    }
    visit(Home());
    return elements;
  }
  render();
  for (const effect of effects) effect();
  function element(className: string) {
    const found = render().find((props) => props.className === className);
    assert.ok(found, className);
    return found;
  }
  async function click(className: string) {
    const button = element(className);
    assert.ok(button.onClick && !button.disabled);
    await button.onClick();
  }
  const input = () => render().find((props) => props.onChange)!;
  return { render, element, click, input };
}

for (const submit of ["click", "ctrlKey", "metaKey"] as const) {
  test(`rechecking n3-6 via ${submit} counts one graded attempt`, async (t) => {
    const exercise = practiceCorpus.find((item) => item.id === "n3-6")!;
    const id = "causative_passive";
    const points = getGrammarPointsForRank("N3");
    const target = points.find((point) => point.id === id)!;
    const mastered = points.filter((point) => point !== target).slice(0, 5);
    const snapshots = [...mastered, target].map((point) => {
      const masteryLevel = point === target ? 74 : 85;
      return {
        grammarPointId: point.id,
        name: point.name,
        jlptLevel: point.jlptLevel,
        masteryLevel,
        accuracy: 0.8,
        attempts: 10,
        lastPracticed: new Date(0),
        band: getMasteryBand(masteryLevel),
      };
    });
    const concept = snapshots.find((entry) => entry.grammarPointId === id)!;
    const translations: string[] = [];
    const requests: string[] = [];
    const initialXP = 300;
    let totalXP = initialXP;
    t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
      requests.push(url);
      if (url === "/api/generate-sentence") return new Response(null, { status: 503 });
      if (url === "/api/user-stats") {
        const { rank, currentRankProgress } = evaluateRankProgress(snapshots, "N3");
        return Response.json({
          rank,
          rankProgress: currentRankProgress,
          totalXP,
          totalAttempts: 12 + translations.length,
          strongGrammarPoints: [{ id, masteryLevel: concept.masteryLevel }],
        });
      }
      assert.equal(url, "/api/correct-translation");
      const body = JSON.parse(String(init.body));
      assert.deepEqual(body.grammarPointsUsed, [id]);
      translations.push(body.userTranslation);
      const accuracy = 0.8;
      const delta = masteryDeltaFromAccuracy(accuracy, concept.attempts);
      concept.masteryLevel = Math.round(concept.masteryLevel + delta);
      concept.attempts++;
      const xpGain = computeAttemptXP({ accuracy });
      totalXP += xpGain;
      return Response.json({
        accuracyScore: accuracy,
        feedback: "Check the verb.",
        progressUpdate: { xpGain, masteryChanges: [{ name: target.name, delta }] },
      });
    });
    const page = mount(t);
    await setImmediate();
    assert.equal(page.element("prompt").children, exercise.japanese);
    const answer = "I had to clean the classroom.";
    page.input().onChange!({ target: { value: answer, selectionStart: answer.length } });
    await page.click("primary");
    await setImmediate();

    function profile() {
      page.element("account").onClick!();
      const modal = page.render().find((props) => !!props.stats);
      assert.ok(modal?.stats);
      const { rank, strongGrammarPoints, totalXP, totalAttempts } = modal.stats;
      modal.onClose!();
      return {
        rank,
        mastery: strongGrammarPoints.find((point) => point.id === id)?.masteryLevel,
        gain: totalXP - initialXP,
        totalAttempts,
      };
    }
    const before = profile();
    assert.deepEqual(before, { rank: "N3", mastery: 77, gain: 24, totalAttempts: 13 });
    await page.click("secondary");
    assert.equal(page.input().value, answer);
    if (submit === "click") await page.click("primary");
    else {
      page.input().onKeyDown!({
        key: "Enter",
        [submit]: true,
        nativeEvent: { isComposing: false },
        preventDefault() {},
      });
    }
    await setImmediate();
    assert.equal(page.render().find((p) => !!p.result)?.result?.feedback, "Check the verb.");
    assert.deepEqual({ ...profile(), translations }, { ...before, translations: [answer] });
    assert.deepEqual(requests, [
      "/api/user-stats",
      "/api/generate-sentence",
      "/api/correct-translation",
      "/api/user-stats",
    ]);
  });
}
