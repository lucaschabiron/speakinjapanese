import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import {
  correctTranslation,
  generateSentence,
  getConfiguredModel,
  getModelProvider,
} from "../src/lib/openai";
import { gradePlacementStage } from "../src/lib/grade-placement";
import { grammarPoints } from "../src/data/grammarPoints";

function configure(t: TestContext) {
  const saved = process.env;
  t.after(() => {
    process.env = saved;
  });
  process.env = {
    ...saved,
    OPENROUTER_API_KEY: "test-router",
    OPENAI_API_KEY: "test-direct",
  };
  delete process.env.OPENROUTER_GENERATION_MODEL;
  delete process.env.OPENROUTER_CORRECTION_MODEL;
  delete process.env.OPENAI_GENERATION_MODEL;
  delete process.env.OPENAI_CORRECTION_MODEL;
  delete process.env.OPENAI_MODEL;
  delete process.env.OPENAI_BASE_URL;
}

test("OpenAI takes precedence with Terra defaults and per-task overrides", (t) => {
  configure(t);
  assert.equal(getModelProvider(), "openai");
  assert.equal(getConfiguredModel("generation"), "gpt-6.1-terra");
  assert.equal(getConfiguredModel("correction"), "gpt-6.1-terra");
  process.env.OPENAI_MODEL = " shared ";
  process.env.OPENAI_GENERATION_MODEL = " ";
  process.env.OPENAI_CORRECTION_MODEL = " custom ";
  assert.equal(getConfiguredModel("generation"), "shared");
  assert.equal(getConfiguredModel("correction"), "custom");
  process.env.OPENAI_GENERATION_MODEL = "specific";
  assert.equal(getConfiguredModel("generation"), "specific");
  assert.equal(getConfiguredModel("correction"), "custom");
});

test("OpenRouter remains available without an OpenAI key", (t) => {
  configure(t);
  process.env.OPENAI_API_KEY = " ";
  assert.equal(getModelProvider(), "openrouter");
  assert.equal(getConfiguredModel("generation"), "mistralai/mistral-5-nano");
  assert.equal(getConfiguredModel("correction"), "mistralai/mistral-5-flash");
  process.env.OPENROUTER_GENERATION_MODEL = " example/model ";
  assert.equal(getConfiguredModel("generation"), "example/model");
  assert.equal(getConfiguredModel("correction"), "mistralai/mistral-5-flash");
  process.env.OPENROUTER_API_KEY = " ";
  assert.equal(getModelProvider(), null);
  assert.equal(getConfiguredModel("generation"), null);
});

test("generation, reading and placement use strict OpenRouter schemas with the right models", async (t) => {
  configure(t);
  delete process.env.OPENAI_API_KEY;
  const calls: string[] = [];
  const outputs: Record<string, unknown> = {
    generated_sentence: {
      sentence: "雨が降りました。",
      language: "ja",
      grammarPointsUsed: ["past_tense"],
      difficulty: 2,
      expectedTranslations: ["It rained."],
      topic: "weather",
      hints: [],
    },
    reading_comprehension: {
      meaningScore: 1,
      feedback: "You understood the past tense.",
      correctedVersion: null,
      strengths: [],
      grammarFeedback: [],
      suggestions: [],
    },
    placement_round: {
      grades: [{ id: "n5-a", meaning: true, grammar: false }],
    },
  };
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "https://openrouter.ai/api/v1/chat/completions");
    assert.equal(
      new Headers(init.headers).get("authorization"),
      "Bearer test-router",
    );
    const body = JSON.parse(String(init.body));
    const format = body.response_format.json_schema;
    assert.equal(body.response_format.type, "json_schema");
    assert.equal(format.strict, true);
    assert.equal(body.provider.require_parameters, true);
    assert.equal(body.provider.zdr, true);
    assert.equal(body.provider.data_collection, "deny");
    assert.equal(body.reasoning.effort, "low");
    assert.equal(body.messages[0].role, "system");
    assert.equal(body.messages[1].role, "user");
    if (format.name === "reading_comprehension")
      assert.equal(format.schema.properties.grammarScore, undefined);
    calls.push(body.model);
    return Response.json({
      choices: [
        {
          finish_reason: "stop",
          message: { content: JSON.stringify(outputs[format.name]) },
        },
      ],
    });
  });
  const result = await generateSentence(
    {
      targetGrammarPoints: ["past_tense"],
      userLevel: 25,
      translationDirection: "jp-to-en",
    },
    grammarPoints,
  );
  assert.equal(result.text, "雨が降りました。");
  const score = await correctTranslation(
    {
      originalText: result.text,
      originalLanguage: "ja",
      targetLanguage: "en",
      userTranslation: "it rained",
      grammarPointsUsed: ["past_tense"],
    },
    grammarPoints,
  );
  assert.equal(score.accuracyScore, 1);
  const review = await gradePlacementStage(0, [
    "didnt go school yesterday",
    null,
    null,
    null,
  ]);
  assert.equal(review[0].isCorrect, true);
  assert.deepEqual(calls, [
    "mistralai/mistral-5-nano",
    "mistralai/mistral-5-flash",
    "mistralai/mistral-5-flash",
  ]);
});

test("OpenAI failures never grade partial answers or switch to OpenRouter", async (t) => {
  configure(t);
  const calls: { url: string; init: RequestInit }[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), init });
    if (calls.length > 1) return new Response(null, { status: 429 });
    return Response.json({
      object: "response",
      status: "incomplete",
      incomplete_details: { reason: "max_output_tokens" },
      output: [
        {
          type: "message",
          role: "assistant",
          content: [
            {
              type: "output_text",
              text: JSON.stringify({
                grades: [{ id: "n5-a", meaning: true, grammar: true }],
              }),
              annotations: [],
            },
          ],
        },
      ],
    });
  });
  const grade = () =>
    gradePlacementStage(0, ["didnt go school yesterday", null, null, null]);
  await assert.rejects(grade);
  await assert.rejects(grade);
  await assert.rejects(
    generateSentence(
      {
        targetGrammarPoints: ["past_tense"],
        userLevel: 25,
        translationDirection: "jp-to-en",
      },
      grammarPoints,
    ),
  );
  process.env.OPENAI_CORRECTION_MODEL = "gpt-6.3-astra";
  await assert.rejects(grade);
  const requests = [];
  for (const { url, init } of calls) {
    assert.equal(url, "https://api.openai.com/v1/responses");
    assert.equal(
      new Headers(init.headers).get("authorization"),
      "Bearer test-direct",
    );
    const body = JSON.parse(String(init.body));
    assert.equal(body.store, false);
    assert.equal(body.text.format.strict, true);
    requests.push([body.text.format.name, body.model, body.reasoning?.effort]);
  }
  assert.deepEqual(requests, [
    ["placement_round", "gpt-6.1-terra", "none"],
    ["placement_round", "gpt-6.1-terra", "none"],
    ["generated_sentence", "gpt-6.1-terra", "none"],
    ["placement_round", "gpt-6.3-astra", "low"],
  ]);
});

test("OpenRouter failures cannot silently send student answers to OpenAI or score a miss", async (t) => {
  configure(t);
  delete process.env.OPENAI_API_KEY;
  const urls: string[] = [];
  const responses = [
    new Response(null, { status: 429 }),
    Response.json({ error: { message: "provider unavailable" } }),
    Response.json({
      choices: [
        { finish_reason: "length", message: { content: '{"grades":[]}' } },
      ],
    }),
    Response.json({
      choices: [{ finish_reason: "stop", message: { content: "invalid" } }],
    }),
  ];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    urls.push(String(url));
    return responses[urls.length - 1];
  });
  for (let i = 0; i < responses.length; i++) {
    await assert.rejects(
      gradePlacementStage(0, [
        "I was absent from school yesterday",
        null,
        null,
        null,
      ]),
    );
  }
  assert.deepEqual(
    urls,
    Array(responses.length).fill(
      "https://openrouter.ai/api/v1/chat/completions",
    ),
  );
});
