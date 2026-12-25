import assert from "node:assert/strict";
import test from "node:test";
import { practiceCorpus } from "../src/data/practiceCorpus";
import { practiceSentence, type Direction } from "../src/lib/practice";
import { getRankDifficultyScore } from "../src/lib/progression";

function rotation(direction: Direction) {
  const level = getRankDifficultyScore("N1");
  const first = practiceSentence(direction, level, 0);
  const sentences = [first];
  for (let index = 1; index <= practiceCorpus.length; index++) {
    const previous = sentences[index - 1].text;
    const next = practiceSentence(direction, level, index, previous);
    if (next.text === first.text) return sentences;
    sentences.push(next);
  }
  assert.fail(`Incomplete N1 rotation in ${direction}`);
}

for (const direction of ["jp-to-en", "en-to-jp"] as const) {
  test(`${direction} only credits literary forms for いかんによらず`, () => {
    const literary = rotation(direction).find((s) => {
      const japanese = s.language === "ja" ? s.text : s.expectedTranslations[0];
      return japanese.includes("いかんによらず");
    });
    assert.ok(literary);
    assert.deepEqual(literary.grammarPointsUsed, ["literary_forms"]);
  });
}

test("the N1 library offers separate, reversible practice for all three forms", () => {
  const reading = rotation("jp-to-en");
  const writing = rotation("en-to-jp");
  const prompts = new Set<string>();
  for (const [form, id] of [
    ["いかんによらず", "literary_forms"],
    ["ともなれば", "advanced_conditionals"],
    ["ご足労", "business_keigo"],
  ]) {
    const japanese = reading.find((s) => s.text.includes(form));
    assert.ok(japanese, `Missing N1 exercise for ${form}`);
    const english = writing.find((s) =>
      s.expectedTranslations.includes(japanese.text),
    );
    assert.ok(english && japanese.expectedTranslations.includes(english.text));
    assert.match(english.text, /[A-Za-z]/);
    prompts.add(english.text);
    for (const sentence of [japanese, english]) {
      assert.ok(sentence.grammarPointsUsed.includes(id));
      if (id === "business_keigo") {
        assert.deepEqual(sentence.grammarPointsUsed, [id]);
      }
    }
  }
  assert.equal(prompts.size, 3);
  for (const sentences of [reading, writing]) {
    const business = sentences.filter((s) =>
      s.grammarPointsUsed.includes("business_keigo"),
    );
    assert.equal(business.length, 1);
  }
});
