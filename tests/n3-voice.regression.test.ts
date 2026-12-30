import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Review } from "../src/components/Review";
import { practiceCorpus } from "../src/data/practiceCorpus";
import { practiceSentence } from "../src/lib/practice";

const correction = {
  accuracyScore: 0.8,
  meaningScore: 0.8,
  grammarScore: 0.8,
  naturalnessScore: 0.8,
  feedback: "Good work.",
  strengths: [],
  grammarFeedback: [],
  suggestions: [],
};

const exercises = [
  {
    verb: "聞かれました",
    construction: ["聞く", "聞かれる"],
    roles: [/先生に/, /teacher asks/i, /speaker is asked/i],
    unrelated: /食べられる/,
  },
  {
    verb: "食べさせようとします",
    construction: ["食べる", "食べさせる"],
    roles: [/母は/, /mother tries to make/i, /私に/, /speaker.*eat/i],
    unrelated: /聞かれました|掃除させられました/,
  },
  {
    verb: "掃除させられました",
    construction: ["掃除する", "掃除させられる"],
    roles: [/speaker was forced to clean/i, /does not say who/i],
    unrelated: /teacher|mother|先生|食べさせられる/i,
  },
];

for (const direction of ["jp-to-en", "en-to-jp"] as const) {
  const rotation = practiceCorpus
    .filter((item) => item.id.startsWith("n3-"))
    .map((_, index) => practiceSentence(direction, 55, index));
  for (const { verb, construction, roles, unrelated } of exercises) {
    for (const result of [correction, null]) {
      test(`${direction} notes for ${verb} ${result ? "with feedback" : "offline"}`, () => {
        const sentence = rotation.find((item) => {
          const japanese =
            item.language === "ja" ? item.text : item.expectedTranslations[0];
          return japanese.includes(verb);
        });
        assert.ok(sentence);
        const html = renderToStaticMarkup(
          createElement(Review, { sentence, result, note: "" }),
        );
        const notes = html
          .split("Grammar notes")[1]
          .split("</details>")[0]
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ");
        for (const form of [verb, ...construction]) {
          assert.ok(notes.includes(form), `Missing ${form} in ${notes}`);
        }
        for (const role of roles) assert.match(notes, role);
        assert.doesNotMatch(notes, unrelated);
      });
    }
  }
}
