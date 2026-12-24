import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { POST as generate } from "../src/app/api/generate-sentence/route";
import { POST as correct } from "../src/app/api/correct-translation/route";
import { POST as signIn } from "../src/app/api/auth/request-magic-link/route";
import { getGrammarPointById } from "../src/data/grammarPoints";
import { practiceCorpus } from "../src/data/practiceCorpus";
import { getAppUrl, sendMagicLink } from "../src/lib/email";
import {
  defaultPlacement,
  finalizePlacementResult,
  getNextPlacementQuestion,
  placementQuestionBank,
  placementRank,
  readPlacementResult,
  serializePlacementResult,
  updatePlacementEstimate,
  type PlacementAnswerRecord,
} from "../src/lib/placement";
import { practiceSentence } from "../src/lib/practice";
import { evaluateRankProgress, JLPT_RANK_ORDER } from "../src/lib/progression";
import { mountPracticePage } from "./practice-page";

test("the configured bare Railway domain produces an absolute sign-in link", async (t) => {
  const saved = process.env;
  t.after(() => {
    process.env = saved;
  });
  process.env = {
    ...saved,
    APP_URL: "speakinjapanese.com",
    EMAIL_SERVER_HOST: "smtp.resend.com",
    EMAIL_SERVER_PASSWORD: "dummy",
    EMAIL_SERVER_PORT: "587",
    EMAIL_SERVER_USER: "resend",
    EMAIL_FROM: "test@example.test",
  };
  assert.equal(getAppUrl(), "https://speakinjapanese.com");
  const mock = t.mock.method(
    globalThis,
    "fetch",
    async (_url: string, options: RequestInit) => {
      const mail = JSON.parse(String(options.body));
      assert.match(
        mail.html,
        /href="https:\/\/speakinjapanese\.com\/auth\/verify#token=sample"/,
      );
      assert.ok(
        mail.text.includes(
          "https://speakinjapanese.com/auth/verify#token=sample",
        ),
      );
      return new Response("{}");
    },
  );
  await sendMagicLink("local@example.test", "sample");
  assert.equal(mock.mock.callCount(), 1);
  process.env.APP_URL = "http://localhost:3000/";
  assert.equal(getAppUrl(), "http://localhost:3000");
});

test("placement and practice use known grammar IDs at every rank", () => {
  for (const q of placementQuestionBank)
    assert.ok(q.grammarPointIds.every(getGrammarPointById));
  for (const level of [25, 40, 55, 70, 85]) {
    assert.equal(
      evaluateRankProgress([], placementRank(level)).rank,
      placementRank(level),
    );
    for (let index = 0; index < 7; index++) {
      const writing = practiceSentence("en-to-jp", level, index);
      const reading = practiceSentence("jp-to-en", level, index);
      assert.equal(reading.language, "ja");
      assert.equal(writing.language, "en");
      assert.ok(reading.expectedTranslations.includes(writing.text));
      assert.ok(writing.expectedTranslations.includes(reading.text));
      assert.ok(writing.grammarPointsUsed.every(getGrammarPointById));
      assert.notEqual(
        practiceSentence("en-to-jp", level, index, writing.text).text,
        writing.text,
      );
    }
  }
});

function replayPlacement(missedIds: string[]) {
  const answers: PlacementAnswerRecord[] = [];
  const order: string[] = [];
  let estimate = defaultPlacement.level;
  let question = getNextPlacementQuestion(estimate, order);
  while (question) {
    const { id, difficulty } = question;
    const isCorrect = !missedIds.includes(id);
    answers.push({ questionId: id, difficulty, isCorrect });
    order.push(id);
    estimate = updatePlacementEstimate(estimate, difficulty, isCorrect);
    question = getNextPlacementQuestion(estimate, order, isCorrect, id);
  }
  assert.equal(answers.length, placementQuestionBank.length);
  return { order, answers, result: finalizePlacementResult(answers, estimate) };
}

test("correcting q15 with q1 still wrong preserves or improves placement", () => {
  const before = replayPlacement(["q1", "q15"]);
  const after = replayPlacement(["q1"]);
  assert.deepEqual(after.order, before.order);
  assert.ok(after.result.level >= before.result.level);
  assert.ok(
    JLPT_RANK_ORDER.indexOf(placementRank(after.result.level)) >=
      JLPT_RANK_ORDER.indexOf(placementRank(before.result.level)),
  );
});

test("no single correction lowers placement and a perfect test scores highest", () => {
  // Bits identify missed questions in the bank, independent of presentation order.
  const ids = placementQuestionBank.map((question) => question.id);
  const levels = Array.from({ length: 2 ** ids.length }, (_, mask) => {
    const missed = ids.filter((_, i) => mask & (1 << i));
    return replayPlacement(missed).result.level;
  });
  let comparisons = 0;
  let levelDrops = 0;
  let rankDrops = 0;
  const ranks = levels.map((level) =>
    JLPT_RANK_ORDER.indexOf(placementRank(level)),
  );
  for (let mask = 1; mask < levels.length; mask++) {
    for (let i = 0; i < ids.length; i++) {
      if (!(mask & (1 << i))) continue;
      const corrected = mask & ~(1 << i);
      if (levels[corrected] < levels[mask]) levelDrops++;
      if (ranks[corrected] < ranks[mask]) rankDrops++;
      comparisons++;
    }
  }
  assert.equal(comparisons, 245_760);
  assert.deepEqual({ levelDrops, rankDrops }, { levelDrops: 0, rankDrops: 0 });
  assert.equal(levels[0], Math.max(...levels));
  assert.ok(levels[0] > levels[levels.length - 1]);
});

test("guest practice keeps the suggested rank in both directions on reload", () => {
  const ids = placementQuestionBank.map((question) => question.id);
  const cases = [
    ["q1", "q15"],
    ["q1"],
    ids.slice(7),
    ids.slice(9),
    ids.slice(11),
    [],
  ];
  for (const missed of cases) {
    const { result } = replayPlacement(missed);
    const rank = placementRank(result.level);
    assert.equal(result.label, `JLPT ${rank} practice`);
    const first = practiceCorpus.find(
      (item) => item.id === `${rank.toLowerCase()}-1`,
    );
    assert.ok(first);
    const restored = readPlacementResult(serializePlacementResult(result));
    assert.deepEqual(restored, result);
    for (const { level } of [result, restored]) {
      assert.equal(practiceSentence("en-to-jp", level, 0).text, first.english[0]);
      assert.equal(practiceSentence("jp-to-en", level, 0).text, first.japanese);
    }
  }
});

for (const direction of ["en-to-jp", "jp-to-en"] as const) {
  test(`guest placement survives interaction before stats load (${direction})`, async () => {
    const { result, answers } = replayPlacement(["q1"]);
    const rank = placementRank(result.level);
    const pool = practiceCorpus.filter((item) =>
      item.id.startsWith(`${rank.toLowerCase()}-`),
    );
    const writing = direction === "en-to-jp";
    const prompts = pool.map((item) =>
      writing ? item.english[0] : item.japanese,
    );
    const reverse = pool.map((item) =>
      writing ? item.japanese : item.english[0],
    );
    const storage = new Map([["sj-direction", direction]]);
    const page = mountPracticePage(storage);
    await page.resolveGuest();
    await page.startPracticing(result, answers);
    assert.equal(page.element("prompt").children, prompts[0]);

    const reload = mountPracticePage(storage);
    await reload.resolveGuest();
    assert.equal(reload.element("prompt").children, prompts[0]);

    if (writing) {
      const resumed = mountPracticePage(storage);
      resumed.element("kana").onClick!();
      await resumed.resolveGuest();
      assert.equal(resumed.element("prompt").children, prompts[0]);
      assert.equal(resumed.element("kana")["aria-checked"], false);
      resumed.element("kana").onClick!();
      assert.equal(resumed.element("kana")["aria-checked"], true);
    }

    const resumed = mountPracticePage(storage);
    resumed.element("switch").onClick!();
    const switched = resumed.element("prompt").children;
    await resumed.resolveGuest();
    assert.equal(resumed.element("prompt").children, switched);
    assert.ok(
      reverse.includes(String(switched)),
      `Expected a ${rank} exercise after switching, got ${switched}`,
    );
    resumed.element("switch").onClick!();
    assert.ok(prompts.includes(String(resumed.element("prompt").children)));
  });
}

test("invalid inputs are rejected before contacting a provider", async () => {
  const request = (body: unknown) =>
    new NextRequest("https://example.test", {
      method: "POST",
      body: JSON.stringify(body),
    });
  assert.equal(
    (await generate(request({ translationDirection: "other" }))).status,
    400,
  );
  assert.equal(
    (
      await generate(
        request({ translationDirection: "jp-to-en", userLevel: "invalid" }),
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await correct(
        request({
          originalText: "hello",
          originalLanguage: "en",
          targetLanguage: "en",
          userTranslation: "hello",
        }),
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await correct(
        request({
          originalText: "hello",
          originalLanguage: "en",
          targetLanguage: "ja",
          userTranslation: "x".repeat(1001),
        }),
      )
    ).status,
    400,
  );
  assert.equal(
    (await signIn(request({ email: "a@b.c,other@b.c" }))).status,
    400,
  );
});
