import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { NextRequest } from "next/server";
import { POST as generate } from "../src/app/api/generate-sentence/route";
import { POST as correct } from "../src/app/api/correct-translation/route";
import { POST as signIn } from "../src/app/api/auth/request-magic-link/route";
import { getGrammarPointById } from "../src/data/grammarPoints";
import { practiceCorpus } from "../src/data/practiceCorpus";
import { getAppUrl, sendMagicLink } from "../src/lib/email";
import {
  finalizePlacementResult,
  passedStage,
  stageSize,
  stages,
  placementQuestionBank,
  placementRank,
  readPlacementResult,
  serializePlacementResult,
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
    assert.ok(getGrammarPointById(q.grammarPointId));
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
  for (const q of placementQuestionBank) {
    answers.push({
      questionId: q.id,
      isCorrect: !missedIds.includes(q.id),
      skipped: false,
    });
    if (
      answers.length % stageSize === 0 &&
      !passedStage(answers.length / stageSize - 1, answers.slice(-stageSize))
    )
      break;
  }
  return { answers, result: finalizePlacementResult(answers) };
}

test("correcting an answer can never lower the placement, even at the last round", () => {
  // Exhaust every pattern within each round after passing the earlier rounds.
  for (const [index, stage] of stages.entries()) {
    const ids = placementQuestionBank
      .slice(index * stageSize, (index + 1) * stageSize)
      .map((q) => q.id);
    for (let mask = 0; mask < 2 ** stageSize; mask++) {
      const misses = ids.filter((_, i) => mask & (1 << i));
      const before = replayPlacement(misses).result;
      for (const id of misses) {
        const after = replayPlacement(
          misses.filter((other) => other !== id),
        ).result;
        assert.ok(after.level >= before.level, stage.rank);
      }
    }
  }
  assert.equal(placementRank(replayPlacement([]).result.level), "N1");
  assert.deepEqual(
    stages.map((s) => s.rank),
    JLPT_RANK_ORDER,
  );
});

test("guest practice keeps the suggested rank in both directions on reload", () => {
  const ids = placementQuestionBank.map((question) => question.id);
  const cases = [
    ["n5-a", "n1-c"],
    ["n5-a"],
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
      assert.equal(
        practiceSentence("en-to-jp", level, 0).text,
        first.english[0],
      );
      assert.equal(practiceSentence("jp-to-en", level, 0).text, first.japanese);
    }
  }
});

for (const direction of ["en-to-jp", "jp-to-en"] as const) {
  test(`guest practice restores placement and direction after the account check (${direction})`, async () => {
    const { result, answers } = replayPlacement(["n5-a"]);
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
      await resumed.resolveGuest();
      resumed.element("kana").onClick!();
      assert.equal(resumed.element("prompt").children, prompts[0]);
      assert.equal(resumed.element("kana")["aria-checked"], false);
      resumed.element("kana").onClick!();
      assert.equal(resumed.element("kana")["aria-checked"], true);
    }

    const resumed = mountPracticePage(storage);
    assert.equal(resumed.element("switch").disabled, true);
    await resumed.resolveGuest();
    resumed.element("switch").onClick!();
    const switched = resumed.element("prompt").children;
    assert.ok(
      reverse.includes(String(switched)),
      `Expected a ${rank} exercise after switching, got ${switched}`,
    );
    resumed.element("switch").onClick!();
    assert.ok(prompts.includes(String(resumed.element("prompt").children)));

    const updated = replayPlacement([]);
    await resumed.startPracticing(updated.result, updated.answers);
    resumed.element("switch").onClick!();
    const opposite = writing ? "jp-to-en" : "en-to-jp";
    assert.equal(
      resumed.element("prompt").children,
      practiceSentence(opposite, updated.result.level, 1).text,
    );
  });
}

test("guest Skip generates on demand and keeps the previous direction's hints and draft", async () => {
  const generated = {
    ...practiceSentence("en-to-jp", 25, 0),
    text: "I have coffee every morning.",
  };
  const generations: string[] = [];
  const page = mountPracticePage(
    new Map([["sj-kana", "off"]]),
    async (url, init) => {
      if (url === "/api/user-stats") return new Response(null, { status: 401 });
      generations.push(JSON.parse(String(init.body)).translationDirection);
      return generations.length === 1
        ? Response.json(generated)
        : new Response(null, { status: 503 });
    },
  );
  await setImmediate();
  assert.deepEqual(generations, []);
  await page.click("Skip");
  await page.click("Hint");
  page.type("毎朝");
  page.element("switch").onClick!();
  assert.equal(page.input().value, "");
  assert.ok(page.button("Hint"));
  await page.click("Skip");
  const fallback = page.element("prompt").children;
  page.element("switch").onClick!();
  assert.equal(page.element("prompt").children, generated.text);
  assert.equal(page.input().value, "毎朝");
  assert.ok(page.button("Next hint"));
  page.element("switch").onClick!();
  assert.equal(page.element("prompt").children, fallback);
  assert.deepEqual(generations, ["en-to-jp", "jp-to-en"]);
});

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
