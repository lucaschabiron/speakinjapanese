import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProfileModal } from "../src/components/ProfileModal";
import { Review } from "../src/components/Review";
import { getGrammarPointById } from "../src/data/grammarPoints";
import { practiceCorpus } from "../src/data/practiceCorpus";
import type { TranslationCorrectionRequest } from "../src/lib/openai";
import { mountPracticePage } from "./practice-page";

test("the もの note contrasts a remembered habit with a personal impression", () => {
  const point = getGrammarPointById("mono_expressions");
  assert.ok(point);
  assert.match(point.description, /past habit/i);
  assert.match(point.description, /feeling/i);
  assert.match(point.examples[0], /たものだ/);
  assert.match(point.examples[0], /いものだ/);
});

function practiceStore() {
  const rows = ["mono_expressions", "wake", "tokoro"].map((id) => ({
    id,
    grammarPointId: id,
    attempts: 10,
    masteryLevel: 77,
    accuracy: 0.8,
    lastPracticed: new Date(),
  }));
  const user = { placementLevel: 70, overallLevel: 77 };
  type Lookup = { where: { userId_grammarPointId: { grammarPointId: string } } };
  type Update = { where: { id: string }; data: Partial<(typeof rows)[number]> };
  return {
    user: {
      findUniqueOrThrow: () => user,
      findUnique: () => ({
        ...user,
        grammarMastery: rows,
        practiceAttempts: [],
        _count: { practiceAttempts: rows.reduce((sum, r) => sum + r.attempts, 0) },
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

test("N2 library feedback and saved progress distinguish もの from わけ", async (t) => {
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

  for (const direction of ["jp-to-en", "en-to-jp"] as const) {
    await t.test(direction, async () => {
      Object.assign(db, practiceStore());
      const submissions: TranslationCorrectionRequest[] = [];
      const storage = new Map([
        ["sj-direction", direction],
        ["sj-kana", "off"],
      ]);
      const page = mountPracticePage(storage, async (url, init) => {
        if (url === "/api/user-stats") {
          const profile = await getUserLearningProfile("learner");
          const points = (ids: string[]) =>
            profile.grammarProgress
              .filter((p) => ids.includes(p.grammarPointId))
              .map((p) => ({ ...p, id: p.grammarPointId }));
          return Response.json({
            ...profile,
            weakGrammarPoints: points(profile.weakGrammarPoints),
            strongGrammarPoints: points(profile.strongGrammarPoints),
            draggingGrammarPoints: points(profile.draggingGrammarPoints),
            nextRankPreviewPoints: points(profile.nextRankPreviewPoints),
            totalXP: 300,
            level: 2,
            levelInfo: { progressPercent: 50, xpToNextLevel: 100 },
          });
        }
        if (url === "/api/generate-sentence")
          return new Response(null, { status: 503 });
        assert.equal(url, "/api/correct-translation");
        const body: TranslationCorrectionRequest = JSON.parse(String(init.body));
        submissions.push(body);
        if (submissions.length === 1) return new Response(null, { status: 503 });
        await updateUserProgress("learner", body.grammarPointsUsed, 0.8, prisma);
        return Response.json({
          accuracyScore: 0.8,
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

      async function check(answer: string) {
        page.type(answer);
        await page.click("Check answer");
        await setImmediate();
        const body = submissions.at(-1);
        assert.ok(body);
        assert.deepEqual(body.grammarPointsUsed, ["mono_expressions"]);
        assert.equal(body.originalText, page.element("prompt").children);
        assert.ok(body.expectedTranslations?.includes(answer));
        const review = page.find((p) => "result" in p) as
          | ComponentProps<typeof Review>
          | undefined;
        assert.ok(review);
        const html = renderToStaticMarkup(createElement(Review, review));
        assert.match(html, /Example translation/);
        assert.ok(html.includes(answer));
        const notes = html.split("Grammar notes")[1];
        assert.match(notes, /もの expressions/);
        assert.match(notes, /たものだ/);
        assert.match(notes, /いものだ/);
        assert.doesNotMatch(notes, /わけ expressions/);
        return html;
      }

      const before = profileText();
      assert.match(before, /30 attempts/);
      assert.match(before, /もの expressions · N2 77%/);
      assert.match(before, /わけ expressions · N2 77%/);
      const reading = direction === "jp-to-en";
      for (const [form, hint, mastery, attempts] of [
        ["たものだ", /past habit/i, 80, 31],
        ["いものだ", /delight/i, 83, 32],
      ] as const) {
        const item = practiceCorpus.find(
          (s) => s.id.startsWith("n2-") && s.japanese.includes(form),
        );
        assert.ok(item);
        const prompt = reading ? item.japanese : item.english[0];
        const answer = reading ? item.english[0] : item.japanese;
        for (let i = 0; i < practiceCorpus.length; i++) {
          if (page.element("prompt").children === prompt) break;
          await page.click("Skip");
        }
        assert.equal(page.element("prompt").children, prompt);
        assert.match(
          String(page.element("muted text-sm mb-3").children),
          /generation is unavailable/,
        );
        await page.click("Hint");
        assert.match(String(page.element("note mb-4").children), hint);
        await page.click("Next hint");
        assert.match(String(page.element("note mb-4").children), /ものだ/);
        if (form === "たものだ") {
          const offline = await check(answer);
          assert.match(offline, /Feedback is unavailable/);
          assert.doesNotMatch(offline, /XP|mastery/);
          assert.equal(profileText(), before);
          await page.click("Try again");
        }
        assert.match(await check(answer), /80%/);
        const after = profileText();
        assert.ok(after.includes(`${attempts} attempts`));
        assert.ok(after.includes(`もの expressions · N2 ${mastery}%`));
        assert.match(after, /わけ expressions · N2 77%/);
        if (form === "たものだ") await page.click("Next sentence");
      }
      assert.equal(submissions.length, 3);
    });
  }
});
