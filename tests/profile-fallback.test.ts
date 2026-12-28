import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { practiceCorpus } from "../src/data/practiceCorpus";
import { mountPracticePage } from "./practice-page";

test("manual recovery during Skip keeps the draft until generation fails and uses N2", async () => {
  const reads = [
    Response.json({ rank: "N3", totalXP: 300, totalAttempts: 12 }),
    new Response(null, { status: 503 }),
    Response.json({ rank: "N2", totalXP: 324, totalAttempts: 13 }),
  ];
  let disconnect!: (error: Error) => void;
  const generation = new Promise<Response>((_, reject) => {
    disconnect = reject;
  });
  const requests: string[] = [];
  const page = mountPracticePage(
    new Map([["sj-direction", "jp-to-en"]]),
    async (url, init) => {
      requests.push(`${init.method ?? "GET"} ${url}`);
      if (url === "/api/user-stats") return reads.shift()!;
      if (url === "/api/generate-sentence") return generation;
      assert.equal(url, "/api/correct-translation");
      return Response.json({ accuracyScore: 0.8, progressUpdate: { xpGain: 24 } });
    },
  );
  await setImmediate();
  page.type("I cleaned the classroom.");
  await page.click("Check answer");
  await setImmediate();
  assert.ok(page.find((p) => p.role === "alert"));
  page.press("r");
  page.type("A new draft");
  const skip = page.click("Skip");
  await page.click("Retry loading profile");
  assert.equal(page.input().value, "A new draft");
  assert.equal(page.find((p) => p.role === "alert"), undefined);
  assert.ok(page.button("N2 · 324 XP"));

  disconnect(new Error("Offline"));
  await skip;
  const prompt = page.element("prompt").children;
  assert.ok(
    practiceCorpus.some(
      (item) => item.id.startsWith("n2-") && item.japanese === prompt,
    ),
  );
  assert.deepEqual(requests, [
    "GET /api/user-stats",
    "POST /api/correct-translation",
    "GET /api/user-stats",
    "POST /api/generate-sentence",
    "GET /api/user-stats",
  ]);
});
