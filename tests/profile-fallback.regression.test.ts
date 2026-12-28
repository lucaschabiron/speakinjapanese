import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { practiceCorpus } from "../src/data/practiceCorpus";
import { mountPracticePage } from "./practice-page";

test("local fallback uses the promotion received while generating the next sentence", async () => {
  let finishOlder!: (response: Response) => void;
  let finishPromotion!: (response: Response) => void;
  let finishGeneration!: (response: Response) => void;
  const reads = [
    Response.json({ rank: "N3", totalXP: 300, totalAttempts: 12 }),
    new Promise<Response>((resolve) => (finishOlder = resolve)),
    new Promise<Response>((resolve) => (finishPromotion = resolve)),
  ];
  const generation = new Promise<Response>((resolve) => {
    finishGeneration = resolve;
  });
  const page = mountPracticePage(
    new Map([["sj-direction", "jp-to-en"]]),
    async (url) => {
      if (url === "/api/user-stats") return reads.shift()!;
      if (url === "/api/generate-sentence") return generation;
      assert.equal(url, "/api/correct-translation");
      return Response.json({ accuracyScore: 0.8, progressUpdate: { xpGain: 24 } });
    },
  );
  await setImmediate();
  page.type("First answer");
  await page.click("Check answer");
  await page.click("Try again");
  page.type("Revised answer");
  await page.click("Check answer");
  const next = page.click("Next sentence");
  assert.ok(page.button("N3 · 300 XP"));

  finishPromotion(Response.json({ rank: "N2", totalXP: 348, totalAttempts: 14 }));
  await setImmediate();
  assert.ok(page.button("N2 · 348 XP"));
  finishOlder(Response.json({ rank: "N3", totalXP: 324, totalAttempts: 13 }));
  await setImmediate();
  page.element("account").onClick!();
  const modal = page.find((p) => !!p.stats);
  assert.ok(modal?.stats && modal.onClose);
  assert.equal(modal.stats.rank, "N2");
  assert.equal(modal.stats.totalAttempts, 14);
  modal.onClose();
  finishGeneration(new Response(null, { status: 503 }));
  await next;

  const prompt = page.element("prompt").children;
  const exercise = practiceCorpus.find((item) => item.japanese === prompt);
  assert.ok(exercise);
  assert.match(exercise.id, /^n2-/);
});
