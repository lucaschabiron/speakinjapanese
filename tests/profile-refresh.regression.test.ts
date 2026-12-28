import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { mountPracticePage } from "./practice-page";

test("a successful profile read after another correction clears the earlier alert", async () => {
  const reads = [
    Response.json({ rank: "N3", totalXP: 300, totalAttempts: 12 }),
    new Response(null, { status: 503 }),
    Response.json({ rank: "N2", totalXP: 348, totalAttempts: 14 }),
  ];
  const requests: string[] = [];
  const page = mountPracticePage(
    new Map([["sj-direction", "jp-to-en"]]),
    async (url) => {
      requests.push(url);
      if (url === "/api/user-stats") return reads.shift()!;
      return Response.json({ accuracyScore: 0.8, progressUpdate: { xpGain: 24 } });
    },
  );
  await setImmediate();
  page.type("I cleaned the classroom.");
  await page.click("Check answer");
  await setImmediate();
  assert.ok(page.find((p) => p.role === "alert"));
  assert.ok(page.button("N3 · 300 XP"));

  await page.click("Try again");
  page.type("I had to clean the classroom.");
  await page.click("Check answer");
  await setImmediate();
  assert.deepEqual(requests, [
    "/api/user-stats",
    "/api/correct-translation",
    "/api/user-stats",
    "/api/correct-translation",
    "/api/user-stats",
  ]);
  assert.ok(page.button("N2 · 348 XP"));
  assert.equal(page.find((p) => p.role === "alert"), undefined);
});
