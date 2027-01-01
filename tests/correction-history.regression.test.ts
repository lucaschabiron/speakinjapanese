import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { practiceCorpus } from "../src/data/practiceCorpus";
import {
  computeAttemptXP,
  evaluateRankProgress,
  getGrammarPointsForRank,
  getMasteryBand,
  masteryDeltaFromAccuracy,
} from "../src/lib/progression";
import { mountPracticePage } from "./practice-page";

test("resubmitting the first of two n3-6 answers keeps the original correction and N3 rank", async () => {
  const first = "I had to clean the classroom.";
  const second = "I cleaned the classroom.";
  const id = "causative_passive";
  const points = getGrammarPointsForRank("N3");
  const target = points.find((point) => point.id === id)!;
  const mastered = points.filter((point) => point !== target).slice(0, 5);
  const snapshots = [target, ...mastered].map((point) => {
    const masteryLevel = point === target ? 74 : 85;
    return {
      grammarPointId: point.id,
      name: point.name,
      jlptLevel: point.jlptLevel,
      masteryLevel,
      accuracy: 0.8,
      attempts: 10,
      lastPracticed: new Date(0),
      band: getMasteryBand(masteryLevel),
    };
  });
  const concept = snapshots[0];
  const submissions: string[] = [];
  let totalXP = 300;
  const page = mountPracticePage(
    new Map([["sj-direction", "jp-to-en"]]),
    async (url, init) => {
      if (url === "/api/user-stats") {
        const { rank, currentRankProgress } = evaluateRankProgress(snapshots, "N3");
        return Response.json({
          rank,
          rankProgress: currentRankProgress,
          totalXP,
          totalAttempts: 12 + submissions.length,
          strongGrammarPoints: [{ id, masteryLevel: concept.masteryLevel }],
        });
      }
      assert.equal(url, "/api/correct-translation");
      const body = JSON.parse(String(init.body));
      assert.deepEqual(body.grammarPointsUsed, [id]);
      submissions.push(body.userTranslation);
      const accuracy = body.userTranslation === first ? 0.8 : 0.6;
      const delta = masteryDeltaFromAccuracy(accuracy, concept.attempts);
      concept.masteryLevel = Math.round(concept.masteryLevel + delta);
      concept.attempts++;
      const xpGain = computeAttemptXP({ accuracy });
      totalXP += xpGain;
      return Response.json({
        accuracyScore: accuracy,
        feedback: `Advice ${submissions.length}`,
        progressUpdate: { xpGain, masteryChanges: [{ name: target.name, delta }] },
      });
    },
  );
  await setImmediate();
  const exercise = practiceCorpus.find((item) => item.id === "n3-6")!;
  assert.equal(page.element("prompt").children, exercise.japanese);
  async function check(answer: string) {
    page.type(answer);
    await page.click("Check answer");
    await setImmediate();
  }
  function profile() {
    page.element("account").onClick!();
    const modal = page.find((props) => !!props.stats);
    assert.ok(modal?.stats);
    const { rank, totalXP, totalAttempts, strongGrammarPoints } = modal.stats;
    modal.onClose!();
    return {
      rank, totalXP, totalAttempts,
      mastery: strongGrammarPoints.find((point) => point.id === id)?.masteryLevel,
    };
  }
  await check(first);
  await page.click("Try again");
  await check(second);
  const before = profile();
  assert.deepEqual(before, { rank: "N3", totalXP: 344, totalAttempts: 14, mastery: 77 });

  await page.click("Try again");
  await check(first);
  assert.deepEqual({ ...profile(), submissions }, { ...before, submissions: [first, second] });
  assert.equal(page.find((props) => !!props.result)?.result?.feedback, "Advice 1");
});
