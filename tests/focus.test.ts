import assert from "node:assert/strict";
import test from "node:test";
import { practiceCorpus } from "../src/data/practiceCorpus";
import {
  focusReview,
  formatPracticeSentence,
  practiceSentence,
} from "../src/lib/practice";
import { practiceScreen } from "./practice-screen";

const wa = { id: "particle_wa", name: "は (wa) particle" };

test("a review excludes the current example and keeps all corpus metadata", () => {
  for (const direction of ["en-to-jp", "jp-to-en"] as const) {
    const current = practiceSentence(direction, 25, 0);
    assert.ok(current.grammarPointsUsed.includes(wa.id));
    const choice = focusReview(wa, current, 0);
    assert.ok(choice);
    const sentence = formatPracticeSentence(choice.exercise, direction);
    assert.notEqual(sentence.text, current.text);
    assert.ok(sentence.grammarPointsUsed.includes(wa.id));
    assert.deepEqual(sentence.grammarPointsUsed, choice.exercise.grammarPointsUsed);
    assert.equal(sentence.topic, choice.exercise.topic);
    assert.equal(sentence.difficulty, choice.exercise.difficulty);
    assert.deepEqual(sentence.hints, choice.exercise.hints);
  }
});

test("a sole matching example cannot be repeated as a review", () => {
  const current = practiceSentence("en-to-jp", 40, 3);
  const point = { id: "potential_form", name: "Potential form" };
  assert.ok(current.grammarPointsUsed.includes(point.id));
  assert.equal(focusReview(point, current, 2), null);
});

test("unavailable recommendations leave the answer and normal rotation intact", async t => {
  const { screen, requests } = await practiceScreen(t, "jp-to-en");
  const profile = await screen.type("If I have").click(/N4 ·/);
  assert.match(profile.content, /Negative past.*No other sentence available/);
  const same = await profile.click(/^Close$/);
  assert.equal(same.answer, "If I have");
  assert.equal(same.prompt.children, screen.prompt.children);
  assert.doesNotMatch(same.content, /Next review/);
  const next = await same.click(/^Skip$/);
  assert.equal(requests[0].path, "/api/generate-sentence");
  assert.equal(next.prompt.children, practiceSentence("jp-to-en", 40, 3).text);
});

test("a learner can deselect a recommendation after reopening the profile", async t => {
  const { screen, requests } = await practiceScreen(t, "en-to-jp");
  const profile = await screen.click(/N4 ·/);
  assert.equal(profile.button(/は/)["aria-pressed"], false);
  const selected = await profile.click(/は/);
  const pending = await selected.click(/^Close$/);
  const reopened = await pending.click(/N4 ·/);
  assert.equal(reopened.button(/は/)["aria-pressed"], true);
  const cleared = await reopened.click(/は/);
  assert.equal(cleared.button(/は/)["aria-pressed"], false);
  const same = await cleared.click(/^Close$/);
  assert.doesNotMatch(same.content, /Next review/);
  await same.click(/^Skip$/);
  assert.equal(requests[0].path, "/api/generate-sentence");
});

test("checking the draft keeps the selection until Next sentence", async t => {
  const { screen, requests } = await practiceScreen(t, "jp-to-en");
  const profile = await screen.type("If I have time").click(/N4 ·/);
  const selected = await profile.click(/は/);
  const pending = await selected.click(/^Close$/);
  const checked = await pending.click(/Check answer/);
  assert.equal(requests[0].body.originalText, screen.prompt.children);
  assert.match(checked.content, /Next review.*は/);
  const focused = await checked.click(/Next sentence/);
  assert.doesNotMatch(focused.content, /Next review/);
  assert.ok(practiceCorpus.some(item =>
    item.japanese === focused.prompt.children && item.grammarPointsUsed.includes(wa.id),
  ));
  assert.equal(requests.length, 1);
});

test("switching direction uses the selected exercise in the new direction once", async t => {
  const { screen, requests } = await practiceScreen(t, "en-to-jp");
  const profile = await screen.click(/N4 ·/);
  const selected = await profile.click(/は/);
  const pending = await selected.click(/^Close$/);
  const switched = await pending.click(/Switch translation direction/);
  assert.equal(switched.prompt.lang, "ja");
  assert.ok(practiceCorpus.some(item =>
    item.japanese === switched.prompt.children && item.grammarPointsUsed.includes(wa.id),
  ));
  assert.doesNotMatch(switched.content, /Next review/);
  await switched.click(/^Skip$/);
  assert.equal(requests[0].path, "/api/generate-sentence");
  assert.deepEqual(requests[0].body, { translationDirection: "jp-to-en", userLevel: 40 });
});
