import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { practiceCorpus } from "../src/data/practiceCorpus";
import { mountPracticePage } from "./practice-page";

const initial = { rank: "N3", totalXP: 300, totalAttempts: 12 };
const promoted = { rank: "N2", totalXP: 324, totalAttempts: 13 };
const latest = { rank: "N2", totalXP: 348, totalAttempts: 14 };
const unavailable = () => new Response(null, { status: 503 });

function delayedRead() {
  let finish!: (response: Response) => void;
  const pending = new Promise<Response>((resolve) => (finish = resolve));
  return { pending, finish };
}

async function practice(...reads: (Response | Promise<Response> | Error)[]) {
  const requests: string[] = [];
  const page = mountPracticePage(
    new Map([["sj-direction", "jp-to-en"]]),
    async (url, init) => {
      requests.push(`${init.method ?? "GET"} ${url}`);
      if (url === "/api/user-stats") {
        const response = reads.shift();
        if (response instanceof Error) throw response;
        assert.ok(response);
        return response;
      }
      if (url === "/api/generate-sentence") return unavailable();
      assert.equal(url, "/api/correct-translation");
      return Response.json({ accuracyScore: 0.8, progressUpdate: { xpGain: 24 } });
    },
  );
  await setImmediate();

  async function check(answer: string) {
    page.type(answer);
    await page.click("Check answer");
    await setImmediate();
  }
  function profile() {
    page.element("account").onClick!();
    const modal = page.find((p) => !!p.stats);
    assert.ok(modal?.stats && modal.onClose);
    const { rank, totalXP, totalAttempts } = modal.stats;
    modal.onClose();
    return { rank, totalXP, totalAttempts };
  }
  const alert = () => page.find((p) => p.role === "alert");
  function assertN2Exercise() {
    const prompt = page.element("prompt").children;
    assert.ok(
      practiceCorpus.some(
        (item) => item.id.startsWith("n2-") && item.japanese === prompt,
      ),
    );
  }
  return { page, check, profile, alert, requests, assertN2Exercise };
}

test("opening the profile after a saved correction shows the new attempt and XP", async () => {
  const { check, profile, alert } = await practice(
    Response.json(initial),
    Response.json(promoted),
  );
  assert.deepEqual(profile(), initial);
  await check("I had to clean the classroom.");
  assert.deepEqual(profile(), promoted);
  assert.equal(alert(), undefined);
});

test("retrying a failed profile read preserves the next exercise and ongoing edits", async () => {
  const { pending, finish } = delayedRead();
  const { page, check, profile, alert, requests, assertN2Exercise } =
    await practice(Response.json(initial), new Error("Offline"), pending);
  await check("First answer");
  assert.ok(alert());
  assert.deepEqual(profile(), initial);
  await page.click("Next sentence");
  const prompt = page.element("prompt").children;
  page.type("New draft");
  assert.ok(page.button("Retry loading profile"));
  const retry = page.click("Retry loading profile");
  assert.equal(page.button("Loading profile…")?.disabled, true);
  page.type("New draft in progress ");
  finish(Response.json(promoted));
  await retry;
  await setImmediate();

  assert.equal(alert(), undefined);
  assert.deepEqual(profile(), promoted);
  assert.equal(page.element("prompt").children, prompt);
  assert.equal(page.input().value, "New draft in progress ");
  assert.equal(page.input().readOnly, false);
  await page.click("Skip");
  assertN2Exercise();
  assert.deepEqual(requests, [
    "GET /api/user-stats",
    "POST /api/correct-translation",
    "GET /api/user-stats",
    "POST /api/generate-sentence",
    "GET /api/user-stats",
    "POST /api/generate-sentence",
  ]);
});

test("a second failed read leaves the same correction and another retry available", async () => {
  const { page, check, profile, alert, requests } = await practice(
    Response.json(initial),
    unavailable(),
    unavailable(),
    Response.json(promoted),
  );
  await check("First answer");
  assert.ok(alert());
  await page.click("Retry loading profile");
  await setImmediate();
  assert.ok(alert());
  assert.deepEqual(profile(), initial);
  assert.equal(page.find((p) => !!p.result)?.result?.accuracyScore, 0.8);
  await page.click("Retry loading profile");
  await setImmediate();
  assert.equal(alert(), undefined);
  assert.deepEqual(profile(), promoted);
  assert.deepEqual(requests, [
    "GET /api/user-stats",
    "POST /api/correct-translation",
    "GET /api/user-stats",
    "GET /api/user-stats",
    "GET /api/user-stats",
  ]);
});

for (const late of ["N3", "error"] as const) {
  test(`a late ${late} response cannot undo a more recent N2 refresh`, async () => {
    const { pending, finish } = delayedRead();
    const { page, check, profile, alert, assertN2Exercise } = await practice(
      Response.json(initial),
      pending,
      Response.json(latest),
    );
    await check("First answer");
    await page.click("Try again");
    await check("Revised answer");
    assert.deepEqual(profile(), latest);

    finish(
      late === "N3" ? Response.json({ ...promoted, rank: "N3" }) : unavailable(),
    );
    await setImmediate();
    assert.deepEqual(profile(), latest);
    assert.equal(alert(), undefined);
    await page.click("Next sentence");
    assertN2Exercise();
  });
}

test("a slow initial read cannot replace progress saved while the page was loading", async () => {
  const { pending, finish } = delayedRead();
  const { page, check, profile } = await practice(pending, Response.json(promoted));
  await check("First answer");
  assert.deepEqual(profile(), promoted);
  await page.click("Try again");
  page.type("Revising");
  finish(Response.json(initial));
  await setImmediate();
  assert.deepEqual(profile(), promoted);
  assert.equal(page.input().value, "Revising");
});

test("an older success cannot clear a newer failure or prevent retry", async () => {
  const { pending, finish } = delayedRead();
  const { page, check, profile, alert } = await practice(
    Response.json(initial),
    pending,
    unavailable(),
    Response.json(latest),
  );
  await check("First answer");
  await page.click("Try again");
  await check("Revised answer");
  assert.ok(alert());
  finish(Response.json(promoted));
  await setImmediate();
  assert.ok(alert());
  assert.deepEqual(profile(), initial);
  await page.click("Retry loading profile");
  await setImmediate();
  assert.deepEqual(profile(), latest);
  assert.equal(alert(), undefined);
});
