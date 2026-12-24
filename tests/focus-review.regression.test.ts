import assert from "node:assert/strict";
import test from "node:test";
import { practiceScreen } from "./practice-screen";

test("the learner can read the correction and plan a review before moving on", async t => {
  const { screen, requests } = await practiceScreen(t, "jp-to-en");
  const answer = "If I have time, I want to go to that shop.";
  const checked = await screen.type(answer).click(/Check answer/);
  assert.match(checked.content, /100% · Excellent!/);
  assert.match(checked.content, /Suggested translation/);

  const profile = await checked.click(/N4 ·/);
  const chosen = await profile.click(/は/);
  const pending = await chosen.click(/^Close$/);
  assert.equal(pending.prompt.children, screen.prompt.children);
  assert.equal(pending.answer, answer);
  assert.match(pending.content, /100% · Excellent!/);
  assert.match(pending.content, /Next review.*は/);
  const next = await pending.click(/Next sentence/);
  assert.notEqual(next.prompt.children, screen.prompt.children);
  assert.doesNotMatch(next.content, /Excellent!|Next review/);
  assert.equal(requests.length, 1);
});
