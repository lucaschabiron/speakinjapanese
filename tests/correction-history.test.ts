import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { mountPracticePage } from "./practice-page";

async function twoAnswers(failure?: number | "offline") {
  const submissions: string[] = [];
  const page = mountPracticePage(
    new Map([["sj-direction", "jp-to-en"]]),
    async (url, init) => {
      if (url === "/api/user-stats") return new Response(null, { status: 401 });
      if (url === "/api/generate-sentence") return new Response(null, { status: 503 });
      assert.equal(url, "/api/correct-translation");
      submissions.push(JSON.parse(String(init.body)).userTranslation);
      const count = submissions.length;
      if (count === 3 && failure) {
        if (failure === "offline") throw new Error("Offline");
        return new Response(null, { status: failure });
      }
      return Response.json({
        accuracyScore: [0.8, 0.6, 0.7, 0.9][count - 1],
        feedback: `Advice ${count}`,
        correctedVersion: `Suggestion ${count}`,
        strengths: [],
        grammarFeedback: [`Grammar ${count}`],
        suggestions: [],
      });
    },
    () => false,
  );
  await setImmediate();
  const review = () => page.find((props) => props.result !== undefined);
  page.type("First");
  await page.click("Check answer");
  await page.click("Try again");
  page.type("Second");
  await page.click("Check answer");
  return { page, submissions, review };
}

test("the review switches between complete corrections without replacing the draft", async () => {
  const { page, submissions, review } = await twoAnswers();
  await page.click("Answer 1 · 80%");
  assert.equal(page.input().value, "First");
  assert.equal(page.input().readOnly, true);
  assert.equal(review()?.result?.accuracyScore, 0.8);
  assert.equal(review()?.result?.feedback, "Advice 1");
  assert.equal(review()?.result?.correctedVersion, "Suggestion 1");
  assert.deepEqual(review()?.result?.grammarFeedback, ["Grammar 1"]);
  assert.equal(review()?.previous, undefined);
  assert.match(review()?.note ?? "", /no new attempt/i);
  await page.click("Answer 2 · 60%");
  assert.equal(page.input().value, "Second");
  assert.equal(review()?.result?.accuracyScore, 0.6);
  assert.equal(review()?.result?.feedback, "Advice 2");
  assert.equal(review()?.result?.correctedVersion, "Suggestion 2");
  assert.equal(review()?.previous, 0.8);
  page.press("r");
  page.type("Unfinished draft ");
  await page.click("View last correction");
  await page.click("Answer 1 · 80%");
  await page.click("Back to editing");
  assert.equal(page.input().value, "Unfinished draft ");
  assert.deepEqual(submissions, ["First", "Second"]);
});

for (const key of ["ctrlKey", "metaKey"] as const) {
  test(`${key} + Enter replays a trimmed earlier answer and keeps the latest score`, async () => {
    const { page, submissions, review } = await twoAnswers();
    await page.click("Try again");
    page.type("  First  ");
    page.input().onKeyDown!({
      key: "Enter",
      [key]: true,
      nativeEvent: { isComposing: false },
      preventDefault() {},
    });
    await setImmediate();
    assert.equal(page.input().value, "First");
    assert.equal(review()?.result?.feedback, "Advice 1");
    assert.deepEqual(submissions, ["First", "Second"]);
    await page.click("Back to editing");
    await page.click("View last correction");
    assert.equal(review()?.result?.feedback, "Advice 2");
  });
}

for (const failure of [429, 503, "offline"] as const) {
  test(`after ${failure}, both answers remain available and the third can be retried`, async () => {
    const { page, submissions, review } = await twoAnswers(failure);
    await page.click("Try again");
    page.type("Third");
    await page.click("Check answer");
    assert.equal(review()?.result, null);
    await page.click("Answer 2 · 60%");
    assert.equal(review()?.result?.feedback, "Advice 2");
    await page.click("Answer 1 · 80%");
    assert.equal(review()?.result?.feedback, "Advice 1");
    page.press("r");
    assert.equal(page.input().value, "Third");
    await page.click("Check answer");
    assert.equal(review()?.result?.accuracyScore, 0.9);
    assert.equal(review()?.previous, 0.6);
    assert.deepEqual(submissions, ["First", "Second", "Third", "Third"]);
    await page.click("Answer 1 · 80%");
    await page.click("Answer 3 · 90%");
    assert.equal(review()?.result?.feedback, "Advice 4");
  });
}

test("a new library sentence starts a fresh history even for the same text", async () => {
  const { page, submissions, review } = await twoAnswers();
  const prompt = page.element("prompt").children;
  await page.click("Answer 1 · 80%");
  await page.click("Next sentence");
  assert.notEqual(page.element("prompt").children, prompt);
  assert.equal(page.button("View last correction"), undefined);
  page.type("First");
  await page.click("Check answer");
  assert.equal(page.button("Answer 1 · 80%"), undefined);
  assert.equal(page.button("Answer 2 · 60%"), undefined);
  assert.equal(review()?.result?.accuracyScore, 0.7);
  assert.equal(review()?.previous, undefined);
  assert.deepEqual(submissions, ["First", "Second", "First"]);
});

test("switching direction after comparing graded answers has no draft to discard", async () => {
  const { page } = await twoAnswers();
  await page.click("Answer 1 · 80%");
  page.element("switch").onClick!();
  assert.equal(page.input().value, "");
  assert.equal(page.button("View last correction"), undefined);
  assert.equal(page.button("Answer 1 · 80%"), undefined);
});
