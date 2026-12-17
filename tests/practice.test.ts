import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { POST as generate } from "../src/app/api/generate-sentence/route";
import { POST as correct } from "../src/app/api/correct-translation/route";
import { POST as signIn } from "../src/app/api/auth/request-magic-link/route";
import { getGrammarPointById } from "../src/data/grammarPoints";
import { getAppUrl, sendMagicLink } from "../src/lib/email";
import { placementQuestionBank, placementRank } from "../src/lib/placement";
import { practiceSentence } from "../src/lib/practice";
import { evaluateRankProgress } from "../src/lib/progression";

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
