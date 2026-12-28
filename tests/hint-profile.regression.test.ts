import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { practiceCorpus } from "../src/data/practiceCorpus";
import { mountPracticePage } from "./practice-page";

const coffee = "I drink coffee every morning.";
const firstHint = "Watch the object particle を.";
const secondHint = "This is a present tense habit.";

function startWithPendingProfile() {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const corrections: unknown[] = [];
  const generations: unknown[] = [];
  const page = mountPracticePage(
    new Map([["sj-kana", "off"]]),
    async (url, init) => {
      if (url === "/api/user-stats") {
        await pending;
        return Response.json({
          rank: "N3",
          placementLevel: 55,
          totalAttempts: 0,
          totalXP: 0,
        });
      }
      if (url === "/api/correct-translation") {
        corrections.push(JSON.parse(String(init.body)));
        return Response.json({
          accuracyScore: 1,
          progressUpdate: { xpGain: 30 },
        });
      }
      if (url === "/api/generate-sentence")
        generations.push(JSON.parse(String(init.body)));
      return new Response(null, { status: 503 });
    },
  );
  assert.equal(page.element("prompt").children, coffee);
  async function loadProfile() {
    release();
    await setImmediate();
    assert.match(String(page.element("account").children), /N3/);
  }
  function hints() {
    return Array.from(page.element("note mb-4").children as string[]);
  }
  async function checkFallback(action: string) {
    await page.click(action);
    assert.deepEqual(generations, [
      { translationDirection: "en-to-jp", userLevel: 55 },
    ]);
    const prompt = page.element("prompt").children;
    assert.ok(
      practiceCorpus.some(
        (item) => item.id.startsWith("n3-") && item.english[0] === prompt,
      ),
    );
    assert.ok(page.button("Hint"));
    assert.equal(page.find((p) => p.className === "note mb-4"), undefined);
  }
  return { page, loadProfile, hints, corrections, checkFallback };
}

test("a late profile keeps the prompt and the first hint before typing", async () => {
  const { page, loadProfile, hints } = startWithPendingProfile();
  await page.click("Hint");
  assert.deepEqual(hints(), [firstHint]);
  await loadProfile();
  assert.equal(page.element("prompt").children, coffee);
  assert.deepEqual(hints(), [firstHint]);
  await page.click("Next hint");
  assert.deepEqual(hints(), [firstHint, secondHint]);
});

test("hiding both hints still keeps the exercise when the profile arrives", async () => {
  const { page, loadProfile, hints, checkFallback } = startWithPendingProfile();
  await page.click("Hint");
  await page.click("Next hint");
  assert.deepEqual(hints(), [firstHint, secondHint]);
  await page.click("Hide hints");
  await loadProfile();
  assert.equal(page.element("prompt").children, coffee);
  assert.ok(page.button("Hint"));
  assert.equal(page.find((p) => p.className === "note mb-4"), undefined);
  await page.click("Hint");
  assert.deepEqual(hints(), [firstHint]);
  await checkFallback("Skip");
});

test("correction uses the hinted exercise and the next fallback uses the profile rank", async () => {
  const { page, loadProfile, corrections, checkFallback } =
    startWithPendingProfile();
  await page.click("Hint");
  await loadProfile();
  const answer = "毎朝コーヒーを飲みます。";
  page.type(answer);
  await page.click("Check answer");
  assert.deepEqual(corrections, [
    {
      originalText: coffee,
      originalLanguage: "en",
      userTranslation: answer,
      targetLanguage: "ja",
      expectedTranslations: ["私は毎朝コーヒーを飲みます。"],
      grammarPointsUsed: ["particle_wa", "particle_wo", "present_tense"],
    },
  ]);
  await checkFallback("Next sentence");
});
