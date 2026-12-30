import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";
import React, { type ComponentProps } from "react";
import { ProfileModal } from "../src/components/ProfileModal";
import type { TranslationCorrectionRequest } from "../src/lib/openai";
import { computeAttemptXP } from "../src/lib/progression";
import { mountPracticePage } from "./practice-page";
import { grammarPoints } from "../src/data/grammarPoints";
import { practiceCorpus } from "../src/data/practiceCorpus";
import { practiceForPoint, type Direction } from "../src/lib/practice";
import { isValidTranslationSource } from "../src/lib/translation-validation";

test("focus uses a reversible local example only when it covers the selected concept", () => {
  for (const { id } of grammarPoints) {
    const reading = practiceForPoint("jp-to-en", id);
    const writing = practiceForPoint("en-to-jp", id);
    const examples = practiceCorpus.filter((s) => s.grammarPointsUsed.includes(id));
    if (!examples.length) {
      assert.equal(reading, undefined, id);
      assert.equal(writing, undefined, id);
      continue;
    }
    assert.ok(reading && writing, id);
    const source = examples.find((s) => s.japanese === reading.text);
    assert.ok(source, id);
    assert.equal(writing.text, source.english[0]);
    assert.deepEqual(reading.expectedTranslations, source.english);
    assert.deepEqual(writing.expectedTranslations, [source.japanese]);
    for (const exercise of [reading, writing]) {
      const { text, expectedTranslations, grammarPointsUsed } = exercise;
      assert.deepEqual(grammarPointsUsed, source.grammarPointsUsed);
      assert.deepEqual(exercise.hints, source.hints);
      assert.ok(isValidTranslationSource(text, expectedTranslations, grammarPointsUsed));
    }
  }
});

const target = "conditional_tara";
const db = {};

async function learner(t: TestContext, direction: Direction, firstRefresh?: Promise<void>) {
  const requests: string[] = [];
  const submissions: TranslationCorrectionRequest[] = [];
  const rows = grammarPoints
    .filter((p) => p.jlptLevel === "N4" || p.jlptLevel === "N5")
    .map(({ id }) => ({
      id,
      grammarPointId: id,
      masteryLevel: id === target ? 77 : id === "negative_present" ? 45 : 85,
      attempts: 10,
      accuracy: 0.8,
      lastPracticed: new Date(0),
    }));
  const user = { placementLevel: 40, overallLevel: 0 };
  const attempts = Array.from({ length: 10 }, () => ({
    accuracyScore: 0.8, grammarPointsUsed: [target], createdAt: new Date(0),
  }));
  type Lookup = { where: { userId_grammarPointId: { grammarPointId: string } } };
  type Update = { where: { id: string }; data: Partial<(typeof rows)[number]> };
  const shared = globalThis as typeof globalThis & { prisma?: unknown };
  const previous = shared.prisma;
  shared.prisma = Object.assign(db, {
    user: {
      findUnique: () => ({
        ...user,
        grammarMastery: rows,
        practiceAttempts: attempts,
        _count: { practiceAttempts: attempts.length },
      }),
      findUniqueOrThrow: () => user,
      update: ({ data }: { data: Partial<typeof user> }) => Object.assign(user, data),
    },
    grammarMastery: {
      findMany: () => rows,
      findUnique: ({ where }: Lookup) =>
        rows.find((row) => row.id === where.userId_grammarPointId.grammarPointId),
      create: ({ data }: { data: Omit<(typeof rows)[number], "id"> }) =>
        rows.push({ id: data.grammarPointId, ...data }),
      update: ({ where, data }: Update) => {
        const row = rows.find((row) => row.id === where.id);
        assert.ok(row);
        return Object.assign(row, data);
      },
    },
  });
  t.after(() => {
    if (previous === undefined) delete shared.prisma;
    else shared.prisma = previous;
  });
  const { getUserLearningProfile, updateUserProgress } = await import("../src/lib/adaptive");
  const { prisma } = await import("../src/lib/prisma");
  assert.equal(prisma, db);
  const storage = new Map([["sj-direction", direction], ["sj-kana", "off"]]);
  const page = mountPracticePage(storage, async (url, init) => {
    requests.push(url);
    if (url === "/api/user-stats") {
      const profile = await getUserLearningProfile("learner");
      const points = (ids: string[]) => profile.grammarProgress
        .filter((p) => ids.includes(p.grammarPointId))
        .map((p) => ({ ...p, id: p.grammarPointId }));
      const response = Response.json({
        ...profile,
        weakGrammarPoints: points(profile.weakGrammarPoints),
        strongGrammarPoints: points(profile.strongGrammarPoints),
        draggingGrammarPoints: points(profile.draggingGrammarPoints),
        nextRankPreviewPoints: points(profile.nextRankPreviewPoints),
        totalXP: attempts.reduce((sum, a) => sum + computeAttemptXP({ accuracy: a.accuracyScore }), 0),
        level: 2,
        levelInfo: { progressPercent: 50, xpToNextLevel: 142 },
      });
      if (submissions.length === 1) await firstRefresh;
      return response;
    }
    assert.equal(url, "/api/correct-translation");
    const body: TranslationCorrectionRequest = JSON.parse(String(init.body));
    submissions.push(body);
    const accuracyScore = 0.8;
    const { grammarPointsUsed } = body;
    attempts.unshift({ accuracyScore, grammarPointsUsed, createdAt: new Date() });
    await updateUserProgress("learner", grammarPointsUsed, accuracyScore, prisma);
    return Response.json({
      accuracyScore,
      meaningScore: 0.8,
      grammarScore: 0.8,
      naturalnessScore: 0.8,
      feedback: "Good work",
      strengths: [],
      grammarFeedback: [],
      suggestions: [],
      progressUpdate: { xpGain: computeAttemptXP({ accuracy: accuracyScore }), masteryChanges: [] },
    });
  });
  await setImmediate();
  t.mock.method(React, "useState", (initial: unknown) => [initial, () => {}]);

  function profile() {
    page.element("account").onClick!();
    const modal = page.find((props) => "stats" in props) as
      | ComponentProps<typeof ProfileModal>
      | undefined;
    assert.ok(modal);
    const buttons = new Map<string, ComponentProps<"button">>();
    const text: string[] = [];
    function visit(node: React.ReactNode) {
      if (typeof node === "string" || typeof node === "number") text.push(String(node));
      if (!React.isValidElement<ComponentProps<"button">>(node)) return;
      if (node.type === "button" && !node.props.disabled)
        buttons.set(node.props["aria-label"] ?? "", node.props);
      React.Children.forEach(node.props.children, visit);
    }
    visit(ProfileModal(modal));
    return { text: text.join(""), buttons, close: modal.onClose };
  }
  function start() {
    const { text, buttons } = profile();
    assert.match(text, /N3 · 0 of 7/);
    assert.match(text, /たら conditional · N4\s*77%/);
    const button = buttons.get("Practice たら conditional");
    assert.ok(button?.onClick);
    button.onClick({ detail: 0 } as React.MouseEvent<HTMLButtonElement>);
  }
  return { page, requests, submissions, profile, start, rows };
}

for (const direction of ["jp-to-en", "en-to-jp"] as const) {
  test(`${direction} checks the displayed example once and refreshes the profile`, async (t) => {
    const { page, requests, submissions, profile, start, rows } = await learner(t, direction);
    const original = page.element("prompt").children;
    const writing = direction === "en-to-jp";
    const draft = writing ? "途中の答え" : "Unfinished answer";
    page.type(draft);
    start();
    const prompt = page.element("prompt").children;
    const example = practiceCorpus.find((s) => (writing ? s.english[0] : s.japanese) === prompt);
    assert.ok(example && example.grammarPointsUsed.includes(target));
    assert.equal(page.input().value, "");
    const translation = writing ? example.japanese : example.english[0];
    page.type(translation);
    await page.click("Check answer");
    await setImmediate();
    assert.equal(page.find((p) => !!p.result)?.result?.accuracyScore, 0.8);
    await page.click("Try again");
    await page.click("Check answer");
    assert.match(page.find((p) => !!p.result)?.note ?? "", /no new attempt/i);
    assert.deepEqual(submissions, [{
      originalText: prompt,
      originalLanguage: writing ? "en" : "ja",
      userTranslation: translation,
      targetLanguage: writing ? "ja" : "en",
      grammarPointsUsed: example.grammarPointsUsed,
      expectedTranslations: writing ? [example.japanese] : example.english,
    }]);
    const after = profile();
    assert.match(after.text, /264 XP/);
    assert.match(after.text, /11 attempts/);
    assert.match(after.text, /たら conditional · N4\s*80%/);
    assert.equal(rows.find((row) => row.id === target)?.attempts, 11);
    after.close();
    page.press("n");
    assert.equal(page.element("prompt").children, original);
    assert.equal(page.input().value, draft);
    assert.equal(page.button("View last correction"), undefined);
    assert.deepEqual(requests, ["/api/user-stats", "/api/correct-translation", "/api/user-stats"]);
  });
}

test("a late profile from the original exercise cannot undo focused progress", async (t) => {
  let release!: () => void;
  const delayed = new Promise<void>((resolve) => { release = resolve; });
  const { page, start, profile } = await learner(t, "jp-to-en", delayed);
  page.type("Original answer");
  await page.click("Check answer");
  await setImmediate();
  start();
  page.type("If I have time, I want to go to that shop.");
  await page.click("Check answer");
  await setImmediate();
  const latest = profile();
  assert.match(latest.text, /288 XP.*12 attempts/);
  latest.close();
  release();
  await setImmediate();
  assert.equal(profile().text, latest.text);
});

test("leaving without checking restores the prompt, draft and revealed hints", async (t) => {
  const { page, requests, profile, start } = await learner(t, "jp-to-en");
  const prompt = page.element("prompt").children;
  page.type("A draft ");
  await page.click("Hint");
  const hints = page.element("note mb-4").children;
  start();
  assert.ok(page.button("Hint"));
  assert.ok(page.element("switch").disabled);
  const during = profile();
  assert.ok(!during.buttons.has("Practice たら conditional"));
  during.close();
  page.type("Abandoned");
  await page.click("Resume", 0);
  assert.equal(page.element("prompt").children, prompt);
  assert.equal(page.input().value, "A draft ");
  assert.deepEqual(page.element("note mb-4").children, hints);
  assert.match(profile().text, /240 XP.*10 attempts/);
  assert.deepEqual(requests, ["/api/user-stats"]);
});

test("a paused correction and the draft behind it stay with the original sentence", async (t) => {
  const { page, start, submissions } = await learner(t, "jp-to-en");
  page.type("First translation");
  await page.click("Check answer");
  await setImmediate();
  await page.click("Try again");
  page.type("Revised translation");
  await page.click("View last correction");
  start();
  assert.equal(page.button("View last correction"), undefined);
  assert.equal(page.input().readOnly, false);
  await page.click("Resume");
  assert.equal(page.input().value, "First translation");
  assert.equal(page.find((p) => !!p.result)?.result?.feedback, "Good work");
  await page.click("Back to editing");
  assert.equal(page.input().value, "Revised translation");
  assert.equal(submissions.length, 1);
});

test("an uncovered recommendation explains why no exercise is available", async (t) => {
  const { page, profile, requests } = await learner(t, "jp-to-en");
  const prompt = page.element("prompt").children;
  page.type("Keep me");
  const modal = profile();
  assert.match(modal.text, /Negative present · N5\s*45%\s*No local example/);
  assert.equal(modal.buttons.has("Practice Negative present"), false);
  modal.close();
  assert.equal(page.element("prompt").children, prompt);
  assert.equal(page.input().value, "Keep me");
  assert.deepEqual(requests, ["/api/user-stats"]);
});
