import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Review } from "../src/components/Review";
import { practiceCorpus } from "../src/data/practiceCorpus";
import { practiceSentence } from "../src/lib/practice";
import { getRankDifficultyScore } from "../src/lib/progression";
import {
  checkRateLimit,
  getRateLimit,
  getRateLimitIdentifier,
} from "../src/lib/rate-limit";

const level = getRankDifficultyScore("N3");
const userId = "library-learner";

function practiceFor(id: string) {
  for (let index = 0; index < practiceCorpus.length; index++) {
    const sentence = practiceSentence("en-to-jp", level, index);
    if (sentence.grammarPointsUsed.includes(id)) return sentence;
  }
  assert.fail(`Missing library exercise for ${id}`);
}

test("the review names the form illustrated by each corrected N3 translation", () => {
  for (const [id, label] of [
    ["causative_form", "Causative form"],
    ["causative_passive", "Causative passive"],
    ["honorific_basic", "Basic honorific"],
  ]) {
    const sentence = practiceFor(id);
    const html = renderToStaticMarkup(
      createElement(Review, {
        sentence,
        note: "",
        result: {
          accuracyScore: 1,
          grammarScore: 1,
          meaningScore: 1,
          naturalnessScore: 1,
          correctedVersion: sentence.expectedTranslations[0],
          feedback: "Well done.",
          strengths: [],
          grammarFeedback: [],
          suggestions: [],
        },
      }),
    );
    assert.ok(html.includes(sentence.expectedTranslations[0]));
    const notes = html.split("Grammar notes")[1];
    assert.ok(notes.includes(label));
    if (id === "causative_passive") assert.doesNotMatch(notes, /Causative form/);
    if (id === "causative_form") assert.doesNotMatch(notes, /Causative passive/);
  }
});

function practiceStore() {
  const rows = [
    "bakari",
    "noni",
    "tame_ni",
    "passive_form",
    "causative_form",
    "causative_passive",
  ].map((id) => ({
    id,
    grammarPointId: id,
    masteryLevel: id === "causative_passive" ? 70 : 85,
    attempts: 12,
    accuracy: 0.9,
    lastPracticed: new Date(),
  }));
  type Lookup = { where: { userId_grammarPointId: { grammarPointId: string } } };
  type Update = { where: { id: string }; data: Partial<(typeof rows)[number]> };
  const user = { placementLevel: level, overallLevel: 0, jlptEstimate: "N3" };
  return {
    session: {
      findUnique: () => ({
        userId,
        type: "AUTH",
        expiresAt: new Date(Date.now() + 60000),
      }),
    },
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
      findUnique: ({ where }: Lookup) =>
        rows.find(
          (row) =>
            row.grammarPointId === where.userId_grammarPointId.grammarPointId,
        ),
      findMany: () => rows,
      update: ({ where, data }: Update) => {
        const row = rows.find((entry) => entry.id === where.id);
        assert.ok(row);
        return Object.assign(row, data);
      },
    },
  };
}

test("only saved N3 corrections count toward N2 on reopening the profile", async (t) => {
  // Supply the same in-memory records to the transaction and fresh profile reads.
  const shared = globalThis as typeof globalThis & { prisma?: unknown };
  const previous = shared.prisma;
  const db = { ...practiceStore(), $transaction: t.mock.fn() };
  shared.prisma = db;
  t.after(() => {
    if (previous === undefined) delete shared.prisma;
    else shared.prisma = previous;
  });
  const { getUserLearningProfile, updateUserProgress } =
    await import("../src/lib/adaptive");
  const { prisma } = await import("../src/lib/prisma");
  assert.equal(prisma, db);
  const sentence = practiceFor("causative_passive");
  const save = () =>
    updateUserProgress(userId, sentence.grammarPointsUsed, 1, prisma);
  const profile = () => getUserLearningProfile(userId);
  const initial = await profile();
  assert.equal(initial.rank, "N3");
  assert.equal(initial.rankProgress.masteredPoints, 5);
  assert.equal(initial.rankProgress.promotionThreshold, 6);

  await save();
  const before = await profile();
  assert.equal(before.rank, "N3");
  const mastery = (p: typeof before) =>
    p.grammarProgress.find((g) => g.grammarPointId === "causative_passive")
      ?.masteryLevel;
  assert.equal(mastery(initial), 70);
  assert.equal(mastery(before), 76);

  t.mock.method(globalThis, "fetch", () =>
    assert.fail("Unexpected network request"),
  );
  const { AUTH_COOKIE_NAME } = await import("../src/lib/auth");
  const { POST } = await import("../src/app/api/correct-translation/route");
  const request = new NextRequest("https://example.test/api/correct-translation", {
    method: "POST",
    headers: { cookie: `${AUTH_COOKIE_NAME}=fictional` },
    body: JSON.stringify({
      originalText: sentence.text,
      originalLanguage: sentence.language,
      userTranslation: sentence.expectedTranslations[0],
      targetLanguage: "ja",
      grammarPointsUsed: sentence.grammarPointsUsed,
      expectedTranslations: sentence.expectedTranslations,
    }),
  });
  const limit = getRateLimit(userId);
  const key = "correct-translation:" + getRateLimitIdentifier(request, userId);
  for (let i = 0; i < limit.maxRequests; i++) checkRateLimit(key, limit);
  assert.equal((await POST(request)).status, 429);
  const review = renderToStaticMarkup(
    createElement(Review, { sentence, result: null, note: "" }),
  );
  assert.match(review, /Example translation/);
  assert.ok(review.includes(sentence.expectedTranslations[0]));
  assert.equal(db.$transaction.mock.callCount(), 0);
  assert.deepEqual(await profile(), before);

  await save();
  const after = await profile();
  assert.equal(mastery(after), 82);
  assert.equal(after.totalMasteredPoints, 6);
  assert.equal(after.rank, "N2");
  assert.equal(db.user.findUnique().jlptEstimate, "N2");
});
