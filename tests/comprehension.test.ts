import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Review } from "../src/components/Review";
import { correctTranslation } from "../src/lib/openai";

test("reading practice requests comprehension only and uses it for progress", async (t) => {
  const saved = process.env;
  process.env = { ...saved };
  delete process.env.OPENROUTER_API_KEY;
  delete process.env.OPENAI_CORRECTION_MODEL;
  delete process.env.OPENAI_MODEL;
  process.env.OPENAI_API_KEY = "test-key";
  t.after(() => {
    process.env = saved;
  });

  const schemas: string[][] = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (_input: unknown, init: RequestInit) => {
      const request = JSON.parse(String(init.body));
      assert.equal(request.model, "gpt-6.1-terra");
      assert.equal(request.reasoning?.effort, "none");
      const format = request.text.format;
      schemas.push(Object.keys(format.schema.properties));
      const data = {
        meaningScore: 1,
        ...(format.name === "translation_correction"
          ? { accuracyScore: 0.7, grammarScore: 0.5, naturalnessScore: 0.6 }
          : {}),
        feedback: "You understood the negative past.",
        correctedVersion: null,
        strengths: [],
        grammarFeedback: [],
        suggestions: [],
      };
      return Response.json({
        object: "response",
        status: "completed",
        output: [
          {
            type: "message",
            role: "assistant",
            content: [
              {
                type: "output_text",
                text: JSON.stringify(data),
                annotations: [],
              },
            ],
          },
        ],
      });
    },
  );
  for (const reading of [true, false]) {
    const ja = "昨日は学校に行きませんでした。";
    const en = "Yesterday I didn't go to school.";
    const source = reading ? ja : en;
    const target = reading ? en : ja;
    const language = reading ? "ja" : "en";
    const result = await correctTranslation(
      {
        originalText: source,
        originalLanguage: language,
        targetLanguage: reading ? "en" : "ja",
        userTranslation: reading
          ? "yesterday i didnt go school"
          : "昨日学校が行きませんでした",
        expectedTranslations: [target],
        grammarPointsUsed: [],
      },
      [],
    );
    const html = renderToStaticMarkup(
      createElement(Review, {
        result,
        note: "",
        sentence: {
          text: source,
          language,
          expectedTranslations: [target],
          grammarPointsUsed: [],
          difficulty: 1,
        },
      }),
    );
    assert.equal(result.accuracyScore, reading ? 1 : 0.7);
    assert.equal(result.grammarScore, reading ? undefined : 0.5);
    assert.equal(html.includes('aria-label="Grammar"'), !reading);
    assert.equal(html.includes('aria-label="Naturalness"'), !reading);
  }
  assert.deepEqual(
    schemas[0].filter((k) => k.endsWith("Score")),
    ["meaningScore"],
  );
  assert.ok(schemas[1].includes("grammarScore"));
});
