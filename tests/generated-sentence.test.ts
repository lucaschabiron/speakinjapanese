import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";
import { NextRequest } from "next/server";
import { POST as correct } from "../src/app/api/correct-translation/route";
import { POST as generate } from "../src/app/api/generate-sentence/route";
import { PLACEMENT_STORAGE_KEY } from "../src/lib/placement";
import { practiceSentence, type Direction } from "../src/lib/practice";
import { mountPracticePage } from "./practice-page";

let guest = 0;

async function exercise(
  t: TestContext,
  direction: Direction,
  sentence: string,
  references: string[],
  source: "library" | "generated",
  expectedReferences = references,
) {
  const reading = direction === "jp-to-en";
  const generated = {
    sentence,
    language: reading ? "ja" : "en",
    expectedTranslations: references,
    grammarPointsUsed: ["te_form"],
    difficulty: 4,
    hints: [],
    topic: "travel",
  };
  const score = {
    accuracyScore: 0.8,
    meaningScore: 0.8,
    grammarScore: 0.8,
    naturalnessScore: 0.8,
    feedback: "Check the verb.",
    correctedVersion: null,
    strengths: [],
    grammarFeedback: [],
    suggestions: [],
  };
  const saved = process.env;
  process.env = { ...saved, OPENROUTER_API_KEY: "test-router" };
  delete process.env.OPENAI_API_KEY;
  t.after(() => {
    process.env = saved;
  });
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    const name = JSON.parse(String(init.body)).response_format.json_schema.name;
    calls.push(name);
    const content = JSON.stringify(
      name === "generated_sentence" ? generated : score,
    );
    return Response.json({
      choices: [{ finish_reason: "stop", message: { content } }],
    });
  });

  const submissions: unknown[] = [];
  // Give each exercise its own anonymous request quota.
  const ip = `192.0.2.${++guest}`;
  const storage = new Map([
    ["sj-direction", direction],
    ["sj-kana", "off"],
    [PLACEMENT_STORAGE_KEY, JSON.stringify({ level: 40 })],
  ]);
  const page = mountPracticePage(storage, async (url, init) => {
    if (url === "/api/user-stats") return new Response(null, { status: 401 });
    const request = new NextRequest("https://example.test" + url, {
      method: "POST",
      body: init.body,
      headers: { "x-real-ip": ip },
    });
    if (url === "/api/generate-sentence") return generate(request);
    assert.equal(url, "/api/correct-translation");
    submissions.push(JSON.parse(String(init.body)));
    return correct(request);
  });
  await setImmediate();
  await page.click("Skip");
  assert.deepEqual(calls, ["generated_sentence"]);
  const expected =
    source === "library"
      ? practiceSentence(direction, 40, 1)
      : { ...generated, text: sentence, expectedTranslations: expectedReferences };
  assert.equal(page.element("prompt").children, expected.text);
  assert.equal(page.input().value, "");

  const answer = expected.expectedTranslations[0];
  page.type(answer);
  await page.click("Check answer");
  assert.deepEqual(submissions, [
    {
      originalText: expected.text,
      originalLanguage: expected.language,
      targetLanguage: reading ? "en" : "ja",
      userTranslation: answer,
      grammarPointsUsed: expected.grammarPointsUsed,
      expectedTranslations: expected.expectedTranslations,
    },
  ]);
  assert.deepEqual(calls, [
    "generated_sentence",
    reading ? "reading_comprehension" : "translation_correction",
  ]);
  const review = page.find((props) => !!props.result);
  assert.equal(review?.result?.accuracyScore, 0.8);
  await page.click("Try again");
  assert.equal(page.element("prompt").children, expected.text);
  assert.equal(page.input().value, answer);
  assert.equal(page.input().readOnly, false);
}

for (const direction of ["jp-to-en", "en-to-jp"] as const) {
  const reading = direction === "jp-to-en";
  const prompt = reading ? "駅に行ってください。" : "Please go to the station.";
  const answer = reading ? "Please go to the station." : "駅に行ってください。";
  const references = reading
    ? [
        answer,
        "Go to the station, please.",
        "Please head to the station.",
        "Please go to the train station.",
        "Head to the station, please.",
        "Please make your way to the station.",
      ]
    : [
        answer,
        "駅へ行ってください。",
        "駅に行って下さい。",
        "駅へ行って下さい。",
        "駅に向かってください。",
        "駅へ向かってください。",
      ];

  const seventh = reading ? "Go to the station." : "駅まで行ってください。";
  const longPrompt = prompt.padEnd(1000, prompt[0]);
  const longReference = answer.padEnd(1000, answer[0]);

  test(`Skip replaces seven nonempty references (${direction})`, (t) =>
    exercise(t, direction, prompt, [...references, seventh], "library"));

  test(`six references reach correction intact (${direction})`, (t) =>
    exercise(t, direction, prompt, references, "generated"));

  test(`blank references do not count toward the limit (${direction})`, (t) =>
    exercise(t, direction, prompt, [" ", ...references], "generated", references));

  test(`1000 characters are allowed in both fields (${direction})`, (t) =>
    exercise(t, direction, longPrompt, [answer, longReference], "generated"));

  test(`Skip replaces a 1001-character prompt (${direction})`, (t) =>
    exercise(t, direction, longPrompt + "!", [answer], "library"));

  test(`one 1001-character reference triggers fallback (${direction})`, (t) =>
    exercise(t, direction, prompt, [answer, longReference + "!"], "library"));
}
