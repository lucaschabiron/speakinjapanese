import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Review } from "../src/components/Review";
import { practiceCorpus } from "../src/data/practiceCorpus";
import { practiceSentence, type Direction } from "../src/lib/practice";
import { getRankDifficultyScore } from "../src/lib/progression";

const level = getRankDifficultyScore("N5");
const directions = ["en-to-jp", "jp-to-en"] as const;

function exercise(direction: Direction, japanese: string) {
  for (let index = 0; index < practiceCorpus.length; index++) {
    const sentence = practiceSentence(direction, level, index);
    const text =
      sentence.language === "ja" ? sentence.text : sentence.expectedTranslations[0];
    if (text === japanese) return sentence;
  }
  assert.fail(`Missing ${direction} exercise for ${japanese}`);
}

const movie = "その映画はあまりおもしろくなかったです。";
const rain = "昨日は雨が降りました。";

for (const direction of directions) {
  test(`${direction} movie correction covers は and the adjective only`, () => {
    const sentence = exercise(direction, movie);
    assert.deepEqual(sentence.grammarPointsUsed, ["particle_wa", "i_adjectives"]);
    const html = renderToStaticMarkup(
      createElement(Review, {
        sentence,
        note: "",
        result: {
          accuracyScore: 0.8,
          grammarScore: 0.8,
          meaningScore: 0.8,
          naturalnessScore: 0.8,
          correctedVersion: sentence.expectedTranslations[0],
          feedback: "Good work",
          strengths: [],
          grammarFeedback: [],
          suggestions: [],
        },
      }),
    );
    const notes = html.split("Grammar notes")[1];
    assert.match(notes, /は \(wa\) particle/);
    assert.match(notes, /い-adjectives/);
    assert.doesNotMatch(notes, /Past tense/);
  });
}

function learnerStore() {
  const rows = [
    "particle_wa",
    "particle_ga",
    "particle_wo",
    "particle_ni",
    "particle_de",
    "desu_dearu",
    "present_tense",
    "na_adjectives",
    "i_adjectives",
    "past_tense",
  ].map((id) => ({
    id,
    grammarPointId: id,
    masteryLevel: id === "past_tense" ? 77 : 85,
    attempts: 10,
    accuracy: 0.8,
    lastPracticed: new Date(),
  }));
  type Lookup = { where: { userId_grammarPointId: { grammarPointId: string } } };
  type Update = { where: { id: string }; data: Partial<(typeof rows)[number]> };
  const user = { placementLevel: level, overallLevel: 0, jlptEstimate: "N5" };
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

test("only the verb in 降りました completes N5 mastery", async (t) => {
  const shared = globalThis as typeof globalThis & { prisma?: unknown };
  const previous = shared.prisma;
  const db = {};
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
      Object.assign(db, learnerStore());
      const userId = `learner-${direction}`;
      const save = (text: string) =>
        updateUserProgress(
          userId,
          exercise(direction, text).grammarPointsUsed,
          0.8,
          prisma,
        );
      async function readProfile() {
        const profile = await getUserLearningProfile(userId);
        const past = profile.grammarProgress.find(
          (p) => p.grammarPointId === "past_tense",
        );
        assert.ok(past);
        return {
          rank: profile.rank,
          mastered: profile.totalMasteredPoints,
          mastery: past.masteryLevel,
          attempts: past.attempts,
        };
      }

      const before = await readProfile();
      assert.deepEqual(before, {
        rank: "N5",
        mastered: 9,
        mastery: 77,
        attempts: 10,
      });
      await save(movie);
      assert.deepEqual(await readProfile(), before);
      await save(rain);
      assert.deepEqual(await readProfile(), {
        rank: "N4",
        mastered: 10,
        mastery: 80,
        attempts: 11,
      });
    });
  }
});
