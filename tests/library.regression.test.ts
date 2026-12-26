import assert from "node:assert/strict";
import test from "node:test";
import { getGrammarPointById, type JLPTLevel } from "../src/data/grammarPoints";
import { practiceCorpus } from "../src/data/practiceCorpus";
import { practiceSentence, type Direction } from "../src/lib/practice";
import {
  evaluateRankProgress,
  getGrammarPointsForRank,
  getRankDifficultyScore,
  JLPT_RANK_ORDER,
} from "../src/lib/progression";

function rotation(direction: Direction, rank: JLPTLevel) {
  const level = getRankDifficultyScore(rank);
  const first = practiceSentence(direction, level, 0);
  const sentences = [first];
  for (let index = 1; index <= practiceCorpus.length; index++) {
    const previous = sentences[index - 1].text;
    const next = practiceSentence(direction, level, index, previous);
    assert.notEqual(next.text, previous);
    if (next.text === first.text) return sentences;
    sentences.push(next);
  }
  assert.fail(`No complete ${rank} rotation in ${direction}`);
}

for (const direction of ["en-to-jp", "jp-to-en"] as const) {
  for (const rank of JLPT_RANK_ORDER) {
    const { nextRank, currentRankProgress } = evaluateRankProgress([], rank);
    if (!nextRank) continue;

    test(`${direction} library covers promotion from ${rank} to ${nextRank}`, () => {
      const ids = rotation(direction, rank).flatMap((s) => s.grammarPointsUsed);
      const covered = new Set(
        ids.filter((id) => getGrammarPointById(id)?.jlptLevel === rank),
      );
      const needed = currentRankProgress.promotionThreshold;
      assert.ok(
        covered.size >= needed,
        `${rank} covers ${covered.size} of ${needed} required concepts`,
      );
    });
  }

  test(`${direction} offers all N3 concepts in distinct exercises`, () => {
    const sentences = rotation(direction, "N3");
    const prompts = new Set<string>();
    for (const point of getGrammarPointsForRank("N3")) {
      const exercise = sentences.find((s) =>
        s.grammarPointsUsed.includes(point.id),
      );
      assert.ok(exercise, `Missing N3 practice for ${point.id}`);
      assert.ok(exercise.expectedTranslations[0].trim());
      prompts.add(exercise.text);
    }
    assert.equal(prompts.size, 7);
  });
}

test("N3 grammar notes match the Japanese form in both directions", () => {
  const writing = rotation("en-to-jp", "N3");
  const reading = rotation("jp-to-en", "N3");
  for (const [form, concept] of [
    ["食べさせよう", "causative_form"],
    ["掃除させられました", "causative_passive"],
    ["お待ちください", "honorific_basic"],
  ] as const) {
    const prompt = reading.find((s) => s.text.includes(form));
    assert.ok(prompt, `Missing example of ${form}`);
    const reverse = writing.find((s) =>
      s.expectedTranslations.includes(prompt.text),
    );
    assert.ok(reverse && prompt.expectedTranslations.includes(reverse.text));
    for (const exercise of [prompt, reverse]) {
      const concepts = exercise.grammarPointsUsed.filter(
        (id) => getGrammarPointById(id)?.jlptLevel === "N3",
      );
      assert.deepEqual(concepts, [concept]);
    }
  }
});
