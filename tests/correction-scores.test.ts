import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";
import { NextRequest } from "next/server";
import type { UserStats } from "../src/components/ProfileModal";
import { practiceCorpus } from "../src/data/practiceCorpus";
import type { Direction } from "../src/lib/practice";
import { mountPracticePage } from "./practice-page";

const exercise = practiceCorpus.find((item) => item.id === "n3-6")!;
const concept = "causative_passive";

function learnerStore() {
  const rows = [
    "bakari",
    "noni",
    "tame_ni",
    "passive_form",
    "causative_form",
    concept,
  ].map((id) => ({
    id,
    grammarPointId: id,
    masteryLevel: id === concept ? 74 : 85,
    attempts: 10,
    accuracy: 0.8,
    lastPracticed: new Date(),
  }));
  // Twelve previous attempts start the page on n3-6.
  const attempts = Array.from({ length: 12 }, (_, index) => ({
    accuracyScore: 0.8,
    grammarPointsUsed: [index < 10 ? concept : "bakari"],
  }));
  const user = { placementLevel: 55, overallLevel: 0, jlptEstimate: "N3" };
  type Lookup = { where: { userId_grammarPointId: { grammarPointId: string } } };
  type Update = { where: { id: string }; data: Partial<(typeof rows)[number]> };
  return {
    session: {
      findUnique: () => ({
        userId: "learner",
        type: "AUTH",
        expiresAt: new Date(Date.now() + 60000),
      }),
    },
    user: {
      findUniqueOrThrow: () => user,
      findUnique: () => ({
        ...user,
        grammarMastery: rows,
        practiceAttempts: attempts,
        _count: { practiceAttempts: attempts.length },
      }),
      update: ({ data }: { data: Partial<typeof user> }) =>
        Object.assign(user, data),
    },
    practiceAttempt: {
      create: ({ data }: { data: (typeof attempts)[number] }) =>
        attempts.unshift(data),
      findMany: () => attempts,
    },
    grammarMastery: {
      findMany: () => structuredClone(rows),
      findUnique: ({ where }: Lookup) =>
        rows.find((row) => row.id === where.userId_grammarPointId.grammarPointId),
      update: ({ where, data }: Update) => {
        const row = rows.find((entry) => entry.id === where.id);
        assert.ok(row);
        return Object.assign(row, data);
      },
    },
  };
}

// The routes share one cached Prisma client. Reset its records for each test.
const db = {};

async function practice(t: TestContext, direction: Direction) {
  const shared = globalThis as typeof globalThis & { prisma?: unknown };
  const previous = shared.prisma;
  const env = process.env;
  const store = learnerStore();
  const transaction = t.mock.fn(
    (run: (db: typeof store) => Promise<unknown>) => run(store),
  );
  shared.prisma = Object.assign(db, store, { $transaction: transaction });
  process.env = { ...env, OPENROUTER_API_KEY: "test-router" };
  delete process.env.OPENAI_API_KEY;
  t.after(() => {
    process.env = env;
    if (previous === undefined) delete shared.prisma;
    else shared.prisma = previous;
  });
  const { AUTH_COOKIE_NAME } = await import("../src/lib/auth");
  const { POST } = await import("../src/app/api/correct-translation/route");
  const { GET } = await import("../src/app/api/user-stats/route");
  let scores: Record<string, number>;
  t.mock.method(globalThis, "fetch", async () => {
    const content = JSON.stringify({
      ...scores,
      feedback: "Check the verb.",
      correctedVersion: null,
      strengths: [],
      grammarFeedback: [],
      suggestions: [],
    });
    return Response.json({
      choices: [{ finish_reason: "stop", message: { content } }],
    });
  });
  const headers = { cookie: `${AUTH_COOKIE_NAME}=fictional` };
  const stats = () =>
    GET(new NextRequest("https://example.test/api/user-stats", { headers }));
  const statuses: number[] = [];
  const page = mountPracticePage(
    new Map([
      ["sj-direction", direction],
      ["sj-kana", "off"],
    ]),
    async (url, init) => {
      if (url === "/api/user-stats") return stats();
      if (url === "/api/generate-sentence") return new Response(null, { status: 503 });
      assert.equal(url, "/api/correct-translation");
      const response = await POST(
        new NextRequest("https://example.test" + url, {
          method: "POST",
          headers,
          body: String(init.body),
        }),
      );
      statuses.push(response.status);
      return response;
    },
  );
  await setImmediate();
  function profile() {
    page.element("account").onClick!();
    const modal = page.find((props) => "stats" in props) as
      | { stats: UserStats; onClose: () => void }
      | undefined;
    assert.ok(modal);
    const { rank, totalXP, totalAttempts, strongGrammarPoints } = modal.stats;
    modal.onClose();
    const mastery = strongGrammarPoints.find(
      (point) => point.id === concept,
    )?.masteryLevel;
    return { rank, totalXP, totalAttempts, mastery };
  }
  const reading = direction === "jp-to-en";
  assert.equal(
    page.element("prompt").children,
    reading ? exercise.japanese : exercise.english[0],
  );
  const answer = reading ? "I had to clean the classroom." : "教室を掃除しました。";
  page.type(answer);
  const before = profile();
  assert.deepEqual(before, {
    rank: "N3",
    totalXP: 288,
    totalAttempts: 12,
    mastery: 74,
  });
  async function check(response: Record<string, number>) {
    scores = response;
    await page.click("Check answer");
    await setImmediate();
    return page.find((props) => props.result !== undefined);
  }
  async function reject(response: Record<string, number>) {
    const review = await check(response);
    assert.deepEqual(profile(), before);
    assert.equal(statuses.at(-1), 503);
    assert.equal(transaction.mock.callCount(), 0);
    assert.equal(review?.result, null);
    assert.match(review?.note ?? "", /unavailable/i);
    await page.click("Try again");
    assert.equal(page.input().value, answer);
    assert.equal(page.input().readOnly, false);
  }
  return { page, reject, check, statuses, profile };
}

test("n3-6 rejects a reading score of 80 and saves only the valid retry", async (t) => {
  const { reject, check, statuses, profile } = await practice(t, "jp-to-en");
  await reject({ meaningScore: 80 });
  const review = await check({ meaningScore: 0.8 });
  assert.deepEqual(statuses, [503, 200]);
  assert.equal(review?.result?.accuracyScore, 0.8);
  assert.equal(review?.result?.progressUpdate?.xpGain, 24);
  assert.deepEqual(profile(), {
    rank: "N3",
    totalXP: 312,
    totalAttempts: 13,
    mastery: 77,
  });
});

function writingScores(score: number) {
  return {
    accuracyScore: score,
    meaningScore: score,
    grammarScore: score,
    naturalnessScore: score,
  };
}

for (const [field, value] of Object.entries({
  grammarScore: -0.1,
  naturalnessScore: 1.01,
  accuracyScore: 80,
  meaningScore: -1,
})) {
  test(`writing preserves the answer and progress for invalid ${field}`, async (t) => {
    const { reject } = await practice(t, "en-to-jp");
    await reject({ ...writingScores(0.8), [field]: value });
  });
}

for (const direction of ["jp-to-en", "en-to-jp"] as const) {
  test(`${direction} scores of zero and one each record one attempt`, async (t) => {
    const { page, check, statuses, profile } = await practice(t, direction);
    const reading = direction === "jp-to-en";
    const first = await check(reading ? { meaningScore: 0 } : writingScores(0));
    assert.equal(first?.result?.accuracyScore, 0);
    assert.equal(profile().totalAttempts, 13);
    await page.click("Try again");
    page.type(reading ? exercise.english[0] : exercise.japanese);
    const second = await check(reading ? { meaningScore: 1 } : writingScores(1));
    assert.equal(second?.result?.accuracyScore, 1);
    assert.equal(profile().totalAttempts, 14);
    assert.deepEqual(statuses, [200, 200]);
  });
}
