import assert from "node:assert/strict";
import test from "node:test";
import { getGrammarPointsByLevel } from "../src/data/grammarPoints";
import { practiceCorpus } from "../src/data/practiceCorpus";
import { practiceSentence, type Direction } from "../src/lib/practice";

function rotation(direction: Direction) {
  const first = practiceSentence(direction, 70, 0);
  const sentences = [first];
  for (let index = 1; index <= practiceCorpus.length; index++) {
    const previous = sentences[index - 1].text;
    const next = practiceSentence(direction, 70, index, previous);
    assert.notEqual(next.text, previous);
    if (next.text === first.text) return sentences;
    sentences.push(next);
  }
  assert.fail(`N2 rotation never returned to the first prompt in ${direction}`);
}

for (const direction of ["jp-to-en", "en-to-jp"] as const) {
  test(`one ${direction} rotation offers every N2 concept`, () => {
    const covered = new Set(
      rotation(direction).flatMap((s) => s.grammarPointsUsed),
    );
    for (const point of getGrammarPointsByLevel("N2")) {
      assert.ok(covered.has(point.id), `Missing N2 practice for ${point.name}`);
    }
  });
}

test("N2 offers two distinct reversible もの prompts without わけ credit", () => {
  const reading = rotation("jp-to-en");
  const writing = rotation("en-to-jp");
  const memories = reading.find((s) => /たもの(だ|です)/.test(s.text));
  const feeling = reading.find((s) => /いもの(だ|です)/.test(s.text));
  assert.ok(memories, "Missing a past habit with たものだ");
  assert.ok(feeling, "Missing an impression with an adjective and ものだ");
  assert.notEqual(memories.text, feeling.text);
  const prompts = new Set<string>();
  for (const japanese of [memories, feeling]) {
    const english = writing.find((s) =>
      s.expectedTranslations.includes(japanese.text),
    );
    assert.ok(english && japanese.expectedTranslations.includes(english.text));
    assert.match(english.text, /[A-Za-z]/);
    prompts.add(english.text);
    for (const exercise of [japanese, english]) {
      assert.deepEqual(exercise.grammarPointsUsed, ["mono_expressions"]);
    }
  }
  assert.equal(prompts.size, 2);
});
