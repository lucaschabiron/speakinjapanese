import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProfileModal } from "../src/components/ProfileModal";
import { Review } from "../src/components/Review";
import { practiceCorpus, type PracticeSentence } from "../src/data/practiceCorpus";
import type { TranslationCorrectionRequest } from "../src/lib/openai";
import {
  getGrammarPointsForRank,
  getRankDifficultyScore,
} from "../src/lib/progression";
import { mountPracticePage } from "./practice-page";

function learnerStore(requests: TranslationCorrectionRequest[]) {
  const rows = getGrammarPointsForRank("N1").map(({ id }) => ({
    id,
    grammarPointId: id,
    masteryLevel: id === "business_keigo" ? 77 : 85,
    attempts: 10,
    accuracy: 0.8,
    lastPracticed: new Date(),
  }));
  type Lookup = { where: { userId_grammarPointId: { grammarPointId: string } } };
  type Update = { where: { id: string }; data: Partial<(typeof rows)[number]> };
  const user = { placementLevel: getRankDifficultyScore("N1"), overallLevel: 0 };
  return {
    user: {
      findUniqueOrThrow: () => user,
      findUnique: () => ({
        ...user,
        grammarMastery: rows,
        practiceAttempts: [],
        _count: { practiceAttempts: 30 + requests.length },
      }),
      update: ({ data }: { data: Partial<typeof user> }) =>
        Object.assign(user, data),
    },
    grammarMastery: {
      findMany: () => rows,
      findUnique: ({ where }: Lookup) =>
        rows.find((r) => r.id === where.userId_grammarPointId.grammarPointId),
      update: ({ where, data }: Update) => {
        const row = rows.find((r) => r.id === where.id);
        assert.ok(row);
        return Object.assign(row, data);
      },
    },
  };
}

test("only the professional translation completes N1 in the reopened profile", async (t) => {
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

  for (const direction of ["jp-to-en", "en-to-jp"] as const) {
    await t.test(direction, async () => {
      const userId = `n1-learner-${direction}`;
      const requests: TranslationCorrectionRequest[] = [];
      Object.assign(db, learnerStore(requests));
      const storage = new Map([
        ["sj-direction", direction],
        ["sj-kana", "off"],
      ]);
      const page = mountPracticePage(storage, async (url, init) => {
        if (url === "/api/generate-sentence")
          return new Response(null, { status: 503 });
        if (url === "/api/user-stats") {
          const profile = await getUserLearningProfile(userId);
          const points = (ids: string[]) =>
            profile.grammarProgress
              .filter((p) => ids.includes(p.grammarPointId))
              .map((p) => ({ ...p, id: p.grammarPointId }));
          return Response.json({
            ...profile,
            strongGrammarPoints: points(profile.strongGrammarPoints),
            weakGrammarPoints: points(profile.weakGrammarPoints),
            draggingGrammarPoints: points(profile.draggingGrammarPoints),
            nextRankPreviewPoints: points(profile.nextRankPreviewPoints),
            totalXP: 300,
            level: 2,
            levelInfo: { progressPercent: 50, xpToNextLevel: 100 },
          });
        }
        assert.equal(url, "/api/correct-translation");
        const body: TranslationCorrectionRequest = JSON.parse(String(init.body));
        requests.push(body);
        const accuracyScore = 0.8;
        await updateUserProgress(
          userId, body.grammarPointsUsed, accuracyScore, prisma,
        );
        return Response.json({
          accuracyScore,
          meaningScore: 0.8,
          grammarScore: 0.8,
          naturalnessScore: 0.8,
          feedback: "Good work",
          strengths: [],
          grammarFeedback: [],
          suggestions: [],
          progressUpdate: { xpGain: 24, masteryChanges: [] },
        });
      });
      await setImmediate();

      function profileText() {
        page.element("account").onClick!();
        const modal = page.find((p) => "stats" in p) as
          | ComponentProps<typeof ProfileModal>
          | undefined;
        assert.ok(modal);
        const html = renderToStaticMarkup(createElement(ProfileModal, modal));
        modal.onClose();
        return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
      }

      async function correct(exercise: PracticeSentence, id: string) {
        const reading = direction === "jp-to-en";
        const prompt = reading ? exercise.japanese : exercise.english[0];
        assert.equal(page.element("prompt").children, prompt);
        page.type(reading ? exercise.english[0] : exercise.japanese);
        await page.click("Check answer");
        await setImmediate();
        const request = requests.at(-1);
        assert.ok(request);
        assert.equal(request.originalText, prompt);
        assert.deepEqual(request.grammarPointsUsed, [id]);
        const review = page.find((p) => !!p.result) as
          | ComponentProps<typeof Review>
          | undefined;
        assert.ok(review);
        const html = renderToStaticMarkup(createElement(Review, review));
        return html.split("Grammar notes")[1];
      }

      const literary = practiceCorpus.find((s) => s.id === "n1-1")!;
      const notes = await correct(literary, "literary_forms");
      assert.match(notes, /Literary forms/);
      assert.doesNotMatch(notes, /Business keigo/);
      const before = profileText();
      assert.match(before, /31 attempts/);
      assert.match(before, /Business keigo · N1 77%/);
      assert.match(before, /N1 · 2 of 3 concepts mastered/);

      await page.click("Next sentence");
      await page.click("Skip");
      const business = practiceCorpus.find((s) => s.japanese.includes("ご足労"));
      assert.ok(business);
      assert.match(await correct(business, "business_keigo"), /Business keigo/);
      const after = profileText();
      assert.match(after, /32 attempts/);
      assert.match(after, /Business keigo · N1 80%/);
      assert.match(after, /N1 · 3 of 3 concepts mastered/);
    });
  }
});
