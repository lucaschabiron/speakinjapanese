import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Review } from "../src/components/Review";
import { getGrammarPointById, grammarPoints } from "../src/data/grammarPoints";
import { practiceCorpus } from "../src/data/practiceCorpus";
import { practiceSentence, type Direction } from "../src/lib/practice";
import { computeAttemptXP, getRankDifficultyScore } from "../src/lib/progression";
import { mountPracticePage } from "./practice-page";

const exercises = [
  {
    rank: "N3",
    japanese: "先生にその質問を聞かれました。",
    points: ["passive_form", "particle_wo"],
  },
  {
    rank: "N3",
    japanese: "母は私に野菜を食べさせようとします。",
    points: ["causative_form", "volitional", "particle_wo"],
  },
  {
    rank: "N5",
    japanese: "駅に八時に行きます。",
    points: ["particle_ni", "present_tense"],
  },
] as const;

function findExercise(direction: Direction, exercise: (typeof exercises)[number]) {
  const level = getRankDifficultyScore(exercise.rank);
  for (let index = 10; index < 10 + practiceCorpus.length; index++) {
    const sentence = practiceSentence(direction, level, index);
    const text = direction === "jp-to-en" ? sentence.text : sentence.expectedTranslations[0];
    if (text === exercise.japanese) return { sentence, index };
  }
  assert.fail(`Missing exercise for ${exercise.japanese}`);
}

for (const direction of ["jp-to-en", "en-to-jp"] as const) {
  for (const exercise of exercises) {
    test(`${direction} hints, submission and notes for ${exercise.japanese}`, async () => {
      const { sentence, index } = findExercise(direction, exercise);
      const submissions: string[][] = [];
      const page = mountPracticePage(
        new Map([["sj-direction", direction], ["sj-kana", "off"]]),
        async (url, init) => {
          if (url === "/api/user-stats") {
            return Response.json({ rank: exercise.rank, totalAttempts: index });
          }
          if (url === "/api/generate-sentence")
            return new Response(null, { status: 503 });
          assert.equal(url, "/api/correct-translation");
          submissions.push(JSON.parse(String(init.body)).grammarPointsUsed);
          return Response.json({
            accuracyScore: 0.8,
            meaningScore: 0.8,
            grammarScore: 0.8,
            naturalnessScore: 0.8,
            feedback: "Good work",
            strengths: [],
            grammarFeedback: [],
            suggestions: [],
          });
        },
      );
      await setImmediate();
      assert.equal(page.element("prompt").children, sentence.text);
      const points = exercise.points.map((id) => getGrammarPointById(id)!);
      await page.click("Hint");
      for (let i = 1; i < points.length; i++) await page.click("Next hint");
      assert.deepEqual(
        Array.from(page.element("note mb-4").children as string[]),
        points.map((point) => point.description),
      );
      await page.click("Hide hints");
      assert.ok(page.button("Hint"));

      page.type(sentence.expectedTranslations[0]);
      await page.click("Check answer");
      assert.deepEqual(submissions, [exercise.points]);
      const props = page.find((p) => !!p.result) as ComponentProps<typeof Review>;
      assert.ok(props);
      const html = renderToStaticMarkup(createElement(Review, props));
      const notes = html.split("Grammar notes")[1];
      for (const point of points) assert.ok(notes.includes(point.name));
      if (exercise.rank === "N3") {
        assert.doesNotMatch(notes, /に \(ni\) particle|Direction, time, purpose marker/);
      }
    });
  }
}

function learnerStore() {
  const rows = grammarPoints.map(({ id }) => ({
    id,
    grammarPointId: id,
    masteryLevel: id === "particle_ni" ? 77 : 50,
    attempts: 10,
    accuracy: 0.8,
    lastPracticed: new Date(),
  }));
  type Lookup = { where: { userId_grammarPointId: { grammarPointId: string } } };
  type Update = { where: { id: string }; data: Partial<(typeof rows)[number]> };
  const user = { placementLevel: 55, overallLevel: 50, jlptEstimate: "N3" };
  return {
    user: {
      findUniqueOrThrow: () => user,
      findUnique: () => ({
        ...user,
        grammarMastery: rows,
        practiceAttempts: [],
        _count: { practiceAttempts: 10 },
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

test("only the station trip advances に in the reopened profile", async (t) => {
  const shared = globalThis as typeof globalThis & { prisma?: unknown };
  const previous = shared.prisma;
  const db = {};
  shared.prisma = db;
  t.after(() => {
    if (previous === undefined) delete shared.prisma;
    else shared.prisma = previous;
  });
  const { getUserLearningProfile, updateUserProgress } = await import("../src/lib/adaptive");
  const { prisma } = await import("../src/lib/prisma");
  assert.equal(prisma, db);

  for (const direction of ["jp-to-en", "en-to-jp"] as const) {
    for (const exercise of exercises) {
      await t.test(`${direction} ${exercise.japanese}`, async () => {
        Object.assign(db, learnerStore());
        const { sentence } = findExercise(direction, exercise);
        const accuracy = 0.8;
        await updateUserProgress("learner", sentence.grammarPointsUsed, accuracy, prisma);
        const profile = await getUserLearningProfile("learner");
        const ni = profile.grammarProgress.find((p) => p.grammarPointId === "particle_ni");
        assert.ok(ni);
        assert.equal(ni.masteryLevel, exercise.rank === "N5" ? 80 : 77);
        assert.equal(ni.attempts, exercise.rank === "N5" ? 11 : 10);
        assert.equal(computeAttemptXP({ accuracy }), 24);
        for (const id of exercise.points) {
          const point = profile.grammarProgress.find((p) => p.grammarPointId === id);
          assert.equal(point?.attempts, 11, id);
        }
      });
    }
  }
});
