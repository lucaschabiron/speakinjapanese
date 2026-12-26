import assert from "node:assert/strict";
import test from "node:test";
import { practiceCorpus } from "../src/data/practiceCorpus";
import type { UserLearningProfile } from "../src/lib/adaptive";
import { computeAttemptXP, getGrammarPointsForRank } from "../src/lib/progression";

const target = "causative_passive";
const exercise = practiceCorpus.find((item) => item.id === "n3-6")!;

function practiceStore() {
  const rows = getGrammarPointsForRank("N3")
    .filter((point) => point.id !== "honorific_basic")
    .map(({ id }) => ({
      id,
      grammarPointId: id,
      masteryLevel: id === target ? 77 : 85,
      attempts: 10,
      accuracy: 0.8,
      lastPracticed: new Date(0),
    }));
  const attempts = Array.from({ length: 10 }, (_, index) => ({
    accuracyScore: 0.8,
    grammarPointsUsed: rows.map((row) => row.id),
    createdAt: new Date(10 - index),
  }));
  const user = { placementLevel: 55, overallLevel: 0, jlptEstimate: "N3" };
  type Lookup = { where: { userId_grammarPointId: { grammarPointId: string } } };
  type Update = { where: { id: string }; data: Partial<(typeof rows)[number]> };
  return {
    attempts,
    user: {
      findUniqueOrThrow: () => user,
      findUnique: () => ({
        ...user,
        grammarMastery: rows,
        practiceAttempts: attempts,
        _count: { practiceAttempts: attempts.length },
      }),
      update: ({ data }: { data: Partial<typeof user> }) => Object.assign(user, data),
    },
    grammarMastery: {
      findMany: () => rows,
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

test("adaptive review after a corrected translation", async (t) => {
  const shared = globalThis as typeof globalThis & { prisma?: unknown };
  const previous = shared.prisma;
  const db = practiceStore();
  shared.prisma = db;
  t.beforeEach(() => {
    Object.assign(db, practiceStore());
  });
  t.after(() => {
    if (previous === undefined) delete shared.prisma;
    else shared.prisma = previous;
  });
  const { getUserLearningProfile, selectAdaptiveGrammarPoints, updateUserProgress } =
    await import("../src/lib/adaptive");
  const { prisma } = await import("../src/lib/prisma");
  assert.equal(prisma, db);
  assert.deepEqual(exercise.grammarPointsUsed, [target]);

  const profile = () => getUserLearningProfile("learner");
  const mastery = (p: UserLearningProfile) =>
    p.grammarProgress.find((point) => point.grammarPointId === target)?.masteryLevel;
  async function save(
    accuracyScore: number,
    grammarPointsUsed = exercise.grammarPointsUsed,
  ) {
    db.attempts.unshift({
      accuracyScore,
      grammarPointsUsed,
      createdAt: new Date(db.attempts.length + 1),
    });
    await updateUserProgress("learner", grammarPointsUsed, accuracyScore, prisma);
    return profile();
  }

  await t.test("mastering n3-6 on retry frees a slot for another N2 point", async () => {
    const first = await save(0.6);
    assert.equal(first.rank, "N3");
    assert.equal(first.rankProgress.masteredPoints, 5);
    assert.equal(mastery(first), 77);
    assert.deepEqual(first.reviewQueue, [target]);

    const retry = await save(0.8);
    assert.equal(mastery(retry), 80);
    assert.equal(retry.rank, "N2");
    assert.equal(retry.totalMasteredPoints, 6);
    const scores = db.attempts.slice(0, 2).map((a) => a.accuracyScore);
    assert.deepEqual(scores, [0.8, 0.6]);
    const gain = scores.reduce(
      (xp, accuracy) => xp + computeAttemptXP({ accuracy }),
      0,
    );
    assert.equal(gain, 44);
    assert.deepEqual(retry.reviewQueue, []);
    const next = selectAdaptiveGrammarPoints(await profile());
    const n2 = getGrammarPointsForRank("N2").map((point) => point.id);
    assert.equal(next.length, 3);
    assert.equal(new Set(next).size, 3);
    assert.ok(!next.includes(target));
    assert.equal(next.filter((id) => n2.includes(id)).length, 2);
  });

  await t.test("a successful retry keeps only the still fragile point in review", async () => {
    const pair = [target, "passive_form"];
    const first = await save(0.6, pair);
    assert.deepEqual(first.reviewQueue, pair);
    const retry = await save(0.72, pair);
    assert.equal(mastery(retry), 79);
    assert.equal(retry.rank, "N3");
    assert.deepEqual(retry.reviewQueue, [target]);
    assert.equal(selectAdaptiveGrammarPoints(retry)[0], target);
  });

  await t.test("a new mistake restores priority even while still mastered", async () => {
    await save(0.6);
    const retry = await save(0.8);
    assert.deepEqual(retry.reviewQueue, []);
    const missed = await save(0.71);
    assert.equal(mastery(missed), 82);
    assert.equal(missed.rank, "N2");
    assert.deepEqual(missed.reviewQueue, [target]);
    assert.equal(selectAdaptiveGrammarPoints(missed)[0], target);
    const unrelated = await save(0.9, ["passive_form"]);
    assert.deepEqual(unrelated.reviewQueue, [target]);
    const recovered = await save(0.72);
    assert.deepEqual(recovered.reviewQueue, []);
  });
});
