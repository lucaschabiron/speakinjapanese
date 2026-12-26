import test from "node:test";
import assert from "node:assert/strict";
import { POST } from "../src/app/api/placement/route";
import { gradePlacementStage } from "../src/lib/grade-placement";
import {
  derivePlacementSeeds,
  finalizePlacementResult,
  parsePlacementAnswers,
  placementQuestionBank,
  placementRank,
  readPlacementAnswers,
  serializePlacementAnswers,
  stages,
  stageQuestions,
  stageSize,
} from "../src/lib/placement";

function records(count: number, missed: number[]) {
  return placementQuestionBank.slice(0, count).map((q, i) => ({
    questionId: q.id,
    isCorrect: !missed.includes(i),
    skipped: missed.includes(i),
  }));
}

test("12 early successes cannot place someone at N2 without N2 evidence", () => {
  const rank = (misses: number[]) =>
    placementRank(finalizePlacementResult(records(16, misses)).level);
  assert.equal(rank([12, 13, 14, 15]), "N3");
  assert.equal(rank([13]), "N3");
  assert.equal(rank([15]), "N3");
  assert.equal(rank([9, 11]), "N5"); // impossible transcript, should have ended at N3
  assert.equal(
    placementRank(finalizePlacementResult(records(12, [9, 11])).level),
    "N4",
  );
  assert.equal(
    placementRank(finalizePlacementResult(records(20, [12, 16, 17])).level),
    "N2",
  );
});

test("incomplete, duplicated, reordered and old quiz answers cannot set placement", () => {
  const round = records(4, [1, 3]);
  assert.ok(parsePlacementAnswers(round));
  for (const invalid of [
    [],
    round.slice(0, 3),
    records(4, []),
    [...round].reverse(),
    [...round.slice(0, 3), round[0]],
    [{ questionId: "q1", isCorrect: true, difficulty: 15 }],
    [{ ...round[0], skipped: true }, ...round.slice(1)],
    records(8, [1, 2]),
  ]) {
    assert.equal(parsePlacementAnswers(invalid), null);
    assert.deepEqual(readPlacementAnswers(JSON.stringify(invalid)), []);
  }
  const raw = serializePlacementAnswers(
    round.map((a) => ({ ...a, translation: "private", example: "example" })),
  );
  assert.deepEqual(JSON.parse(raw), round);
  assert.equal(derivePlacementSeeds(round).length, 2);
  assert.ok(
    derivePlacementSeeds(records(20, [])).every(
      (seed) => seed.masteryLevel < 80,
    ),
  );
});

test("every round has two translations each way and a server example for each", async () => {
  assert.equal(placementQuestionBank.length, stages.length * stageSize);
  assert.equal(
    new Set(placementQuestionBank.map((q) => q.id)).size,
    placementQuestionBank.length,
  );
  for (const stage of stages.keys()) {
    const questions = stageQuestions(stage);
    assert.equal(questions.filter((q) => q.target === "ja").length, 2);
    const skip = await gradePlacementStage(
      stage,
      Array(stageSize).fill(null),
      async () => assert.fail(),
    );
    assert.ok(
      skip.every(
        (item) => item.skipped && !item.isCorrect && item.example.length,
      ),
    );
    const exact = await gradePlacementStage(
      stage,
      skip.map((item) => item.example),
      async () => assert.fail(),
    );
    assert.ok(exact.every((item) => item.isCorrect && !item.skipped));
  }
});

test("grade variants in one batch, matching by ID and requiring form and meaning", async () => {
  const grades = await gradePlacementStage(
    0,
    [
      "I didn’t go to school yesterday",
      "まいしゅうどようびにとしょかんでほんをよみます",
      "This bag was pricey.",
      "昨日りんごが二つ買いました",
    ],
    async (inputs) => {
      assert.deepEqual(
        inputs.map((i) => i.id),
        ["n5-b", "n5-c", "n5-d"],
      );
      return [
        { id: "n5-d", meaning: true, grammar: false },
        { id: "n5-c", meaning: false, grammar: true },
        { id: "n5-b", meaning: true, grammar: true },
      ];
    },
  );
  assert.deepEqual(
    grades.map((item) => item.isCorrect),
    [true, true, false, false],
  );
  const answers = ["Yesterday", null, "Bag", null];
  await assert.rejects(gradePlacementStage(0, answers, async () => []));
  await assert.rejects(
    gradePlacementStage(0, answers, async () =>
      Array(2).fill({ id: "n5-a", meaning: true, grammar: true }),
    ),
  );
});

test("only bounded, complete rounds reach placement grading", async () => {
  const send = (stage: unknown, answers: unknown) =>
    POST(
      new Request("https://example.test/api/placement", {
        method: "POST",
        body: JSON.stringify({ stage, answers }),
      }),
    );
  const empty = Array(4).fill(null);
  for (const stage of [-1, 0.5, 5, "0", null])
    assert.equal((await send(stage, empty)).status, 400);
  for (const invalid of ["", "  ", 124, "a".repeat(351), { correct: true }])
    assert.equal((await send(0, [invalid, null, null, null])).status, 400);
  assert.equal((await send(0, [])).status, 400);
  const response = await send(0, empty);
  assert.equal(response.status, 200);
  assert.ok(
    (await response.json()).every((g: { skipped: boolean }) => g.skipped),
  );
});

test("fronted time expressions pass without a model verdict", async () => {
  for (const answer of [
    "yesterday i didn't go to school",
    "Yesterday, I didn’t go to school.",
    "Yesterday I did not go to school",
  ]) {
    const [first] = await gradePlacementStage(
      0,
      [answer, null, null, null],
      async () => assert.fail(),
    );
    assert.equal(first.isCorrect, true);
  }
});

test("only Japanese production is gated by grammar, but both directions require meaning", async () => {
  const grades = await gradePlacementStage(
    0,
    [
      "i didnt go school yesterday",
      "まいにちはとしょかんでほんをよみます",
      "The bag was cheap",
      "昨日りんごが二つ買いました",
    ],
    async () => [
      { id: "n5-a", meaning: true, grammar: false },
      { id: "n5-b", meaning: false, grammar: true },
      { id: "n5-c", meaning: false, grammar: true },
      { id: "n5-d", meaning: true, grammar: false },
    ],
  );
  assert.deepEqual(
    grades.map((item) => item.isCorrect),
    [true, false, false, false],
  );
  const [reversed] = await gradePlacementStage(
    0,
    ["Yesterday I went to school.", null, null, null],
    async () => [{ id: "n5-a", meaning: false, grammar: true }],
  );
  assert.equal(reversed.isCorrect, false);
});
