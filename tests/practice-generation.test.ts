import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { practiceSentence, type Direction } from "../src/lib/practice";
import { mountPracticePage } from "./practice-page";

const user = { rank: "N3", totalAttempts: 12, placementLevel: 55 };
const generated = {
  "en-to-jp": {
    ...practiceSentence("en-to-jp", 55, 0),
    text: "My train is late.",
    expectedTranslations: ["電車が遅れています。"],
  },
  "jp-to-en": {
    ...practiceSentence("jp-to-en", 55, 1),
    text: "犬と散歩します。",
    expectedTranslations: ["I walk my dog."],
  },
};

for (const [first, second] of [
  ["en-to-jp", "jp-to-en"],
  ["jp-to-en", "en-to-jp"],
] as const) {
  test(`signed-in practice starts in ${first} and generates once per unfinished direction`, async () => {
    const calls: { translationDirection: Direction; userLevel: number }[] = [];
    const corrections: string[] = [];
    const page = mountPracticePage(
      new Map([["sj-direction", first], ["sj-kana", "off"]]),
      async (url, init) => {
        if (url === "/api/user-stats") return Response.json(user);
        const body = JSON.parse(String(init.body));
        if (url === "/api/correct-translation") {
          corrections.push(body.originalText);
          return Response.json({ accuracyScore: 1, progressUpdate: { xpGain: 30 } });
        }
        calls.push(body);
        const mode: Direction = body.translationDirection;
        return Response.json(generated[mode]);
      },
    );
    await setImmediate();
    const prompt = () => page.element("prompt").children;
    const toggle = () => page.element("switch").onClick!();
    assert.equal(prompt(), generated[first].text);
    assert.equal(calls.length, 1);
    page.type("Draft");
    await toggle();
    assert.equal(page.input().value, "");
    for (let i = 0; i < 10; i++) {
      assert.equal(prompt(), generated[second].text);
      await toggle();
      assert.equal(prompt(), generated[first].text);
      assert.equal(page.input().value, "Draft");
      await toggle();
    }
    assert.deepEqual(calls, [
      { translationDirection: first, userLevel: 55 },
      { translationDirection: second, userLevel: 55 },
    ]);

    page.type("Answer");
    await page.click("Check answer");
    await setImmediate();
    assert.deepEqual(corrections, [generated[second].text]);
    await toggle();
    assert.equal(page.input().value, "Draft");
    assert.equal(calls.length, 2);
    await toggle();
    assert.equal(calls.length, 3);
    assert.deepEqual(calls[2], calls[1]);
    assert.equal(page.input().value, "");
  });
}

test("loading blocks extra generation and never shows a provisional library prompt", async () => {
  const pending: ((response: Response) => void)[] = [];
  const page = mountPracticePage(new Map(), async (url) => {
    if (url === "/api/user-stats") return Response.json(user);
    return new Promise<Response>((resolve) => pending.push(resolve));
  });
  const loading = () => {
    assert.equal(page.element("prompt").children, "Loading sentence…");
    assert.equal(page.input().readOnly, true);
    assert.equal(page.element("switch").disabled, true);
    assert.equal(page.button("Skip")?.disabled, true);
  };
  loading();
  await setImmediate();
  loading();
  assert.equal(pending.length, 1);
  pending[0](Response.json(generated["en-to-jp"]));
  await setImmediate();
  // A burst can reach the same handler before React disables the button.
  const switchDirection = page.element("switch").onClick!;
  const switching = switchDirection();
  for (let i = 0; i < 15; i++) switchDirection();
  loading();
  page.element("switch").onClick!();
  assert.equal(pending.length, 2);
  pending[1](Response.json(generated["jp-to-en"]));
  await switching;
  assert.equal(page.element("prompt").children, generated["jp-to-en"].text);
  assert.equal(page.input().readOnly, false);
  await page.element("switch").onClick!();
  assert.equal(page.element("prompt").children, generated["en-to-jp"].text);
  assert.equal(pending.length, 2);
});

test("failed generation keeps a ranked fallback and its notice per direction", async () => {
  const calls: string[] = [];
  const page = mountPracticePage(new Map(), async (url) => {
    if (url === "/api/user-stats") return Response.json(user);
    calls.push(url);
    if (calls.length === 1) return new Response(null, { status: 429 });
    throw new Error("Offline");
  });
  await setImmediate();
  const notice = () => String(page.element("muted text-sm mb-3").children);
  assert.equal(
    page.element("prompt").children,
    practiceSentence("en-to-jp", 55, 12).text,
  );
  assert.match(notice(), /limit/);
  await page.element("switch").onClick!();
  assert.equal(
    page.element("prompt").children,
    practiceSentence("jp-to-en", 55, 13).text,
  );
  assert.match(notice(), /unavailable/);
  await page.element("switch").onClick!();
  assert.match(notice(), /limit/);
  assert.deepEqual(calls, ["/api/generate-sentence", "/api/generate-sentence"]);
});
