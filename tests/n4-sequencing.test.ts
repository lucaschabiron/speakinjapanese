import assert from "node:assert/strict";
import test from "node:test";
import { practiceCorpus } from "../src/data/practiceCorpus";
import { practiceSentence, type Direction } from "../src/lib/practice";
import {
  getGrammarPointsForRank,
  getRankDifficultyScore,
} from "../src/lib/progression";

const level = getRankDifficultyScore("N4");
const directions = ["en-to-jp", "jp-to-en"] as const;
const particle = "particle_kara_made";
const walkPrompt = "ご飯を食べてから、散歩します。";
const drivePrompt = "週末は海まで車で行こう。";

function library(direction: Direction) {
  const sentences = new Map<string, ReturnType<typeof practiceSentence>>();
  let previous: string | undefined;
  for (let i = 0; i < practiceCorpus.length; i++) {
    const sentence = practiceSentence(direction, level, i, previous);
    const japanese =
      direction === "jp-to-en" ? sentence.text : sentence.expectedTranslations[0];
    if (sentences.has(japanese)) break;
    sentences.set(japanese, sentence);
    previous = sentence.text;
  }
  return sentences;
}

function practiceStore() {
  // Fourteen perfect attempts reach 78. A score of 0.67 then adds one point.
  const rows = [
    "te_form",
    "te_iru",
    "te_kudasai",
    "potential_form",
    "conditional_tara",
    "volitional",
    particle,
    "present_tense",
    "particle_de",
  ].map((id) => ({
    id,
    grammarPointId: id,
    attempts: 15,
    accuracy: id === particle ? 14.67 / 15 : 1,
    masteryLevel: id === particle ? 79 : 84,
    lastPracticed: new Date(),
  }));
  type Lookup = { where: { userId_grammarPointId: { grammarPointId: string } } };
  type Update = { where: { id: string }; data: Partial<(typeof rows)[number]> };
  const user = { placementLevel: level, overallLevel: 0, jlptEstimate: "N4" };
  return {
    user: {
      findUniqueOrThrow: () => user,
      findUnique: () => ({
        ...user,
        grammarMastery: rows,
        practiceAttempts: [],
        _count: { practiceAttempts: 0 },
      }),
      update: ({ data }: { data: Partial<typeof user> }) =>
        Object.assign(user, data),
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

for (const direction of directions) {
  test(`${direction} distinguishes てから from まで in N4 practice`, () => {
    const sentences = library(direction);
    const walk = sentences.get(walkPrompt);
    const drive = sentences.get(drivePrompt);
    assert.ok(walk && drive);
    assert.deepEqual(walk.grammarPointsUsed, ["te_form", "present_tense"]);
    assert.ok(drive.grammarPointsUsed.includes(particle));
  });

  test(`${direction} still offers all eight N4 concepts`, () => {
    const offered = new Set(
      [...library(direction).values()].flatMap((s) => s.grammarPointsUsed),
    );
    const points = getGrammarPointsForRank("N4");
    assert.equal(points.length, 8);
    for (const point of points) assert.ok(offered.has(point.id), point.id);
  });
}

test("the profile shows promotion after まで only", async (t) => {
  const shared = globalThis as typeof globalThis & { prisma?: unknown };
  const previous = shared.prisma;
  const db = practiceStore();
  shared.prisma = db;
  t.after(() => {
    if (previous === undefined) delete shared.prisma;
    else shared.prisma = previous;
  });
  const { getUserLearningProfile, updateUserProgress } =
    await import("../src/lib/adaptive");
  const { prisma } = await import("../src/lib/prisma");
  assert.equal(prisma, db);

  for (const direction of directions) {
    await t.test(direction, async () => {
      Object.assign(db, practiceStore());
      const sentences = library(direction);
      const userId = "n4-learner";
      const profile = () => getUserLearningProfile(userId);
      const correct = async (japanese: string) => {
        const sentence = sentences.get(japanese);
        assert.ok(sentence);
        await updateUserProgress(userId, sentence.grammarPointsUsed, 1, prisma);
        return profile();
      };
      const before = await profile();
      const point = (p: typeof before, id: string) =>
        p.grammarProgress.find((g) => g.grammarPointId === id);
      assert.equal(before.rank, "N4");
      assert.equal(before.rankProgress.masteredPoints, 6);
      assert.equal(before.rankProgress.promotionThreshold, 7);
      assert.equal(point(before, particle)?.masteryLevel, 79);

      const walk = await correct(walkPrompt);
      assert.equal(walk.rank, "N4");
      assert.deepEqual(point(walk, particle), point(before, particle));
      assert.equal(point(walk, "te_form")?.masteryLevel, 90);
      assert.equal(point(walk, "present_tense")?.masteryLevel, 90);

      const drive = await correct(drivePrompt);
      assert.equal(point(drive, particle)?.masteryLevel, 85);
      assert.equal(drive.rank, "N3");
    });
  }
});
