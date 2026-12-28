import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { mountPracticePage } from "./practice-page";

type ResponseScore = number | "offline" | "limited" | "unavailable";

async function practice(scores: ResponseScore[]) {
  const submissions: string[] = [];
  const page = mountPracticePage(
    new Map([
      ["sj-direction", "jp-to-en"],
      ["sj-kana", "off"],
    ]),
    async (url, init) => {
      if (url === "/api/user-stats") return new Response(null, { status: 401 });
      if (url === "/api/generate-sentence") return new Response(null, { status: 503 });
      assert.equal(url, "/api/correct-translation");
      submissions.push(JSON.parse(String(init.body)).userTranslation);
      const score = scores.shift();
      if (score === "offline") throw new Error("Offline");
      if (score === "limited") return new Response(null, { status: 429 });
      if (score === "unavailable") return new Response(null, { status: 503 });
      return Response.json({
        accuracyScore: score,
        feedback: `Advice ${submissions.length}`,
        strengths: [],
        grammarFeedback: [],
        suggestions: [],
      });
    },
  );
  await setImmediate();
  const review = () => page.find((props) => props.result !== undefined);
  const check = async (value: string) => {
    page.type(value);
    await page.click("Check answer");
  };
  return { page, submissions, review, check };
}

test("viewing the last correction keeps edits and R returns focus to the draft", async (t) => {
  const { page, check, review, submissions } = await practice([0.8]);
  await check("First answer");
  await page.click("Try again");
  const draft = "A revised answer in progress ";
  page.type(draft);
  const focus = t.mock.fn();
  page.input().ref!.current = { focus };
  // Enter on a native button dispatches its click.
  await page.click("View last correction");
  assert.equal(page.input().readOnly, true);
  assert.equal(page.input().value, "First answer");
  assert.equal(review()?.result?.feedback, "Advice 1");
  assert.match(review()?.note ?? "", /last correction/i);
  page.press("r");
  assert.equal(focus.mock.callCount(), 1);
  assert.equal(page.input().readOnly, false);
  assert.equal(page.input().value, draft);
  assert.equal(review(), undefined);
  assert.deepEqual(submissions, ["First answer"]);
});

test("keyboard navigation restores focus on touch screens without focusing pointer skips", async (t) => {
  const { page, check } = await practice([0.8, 0.9]);
  const focus = t.mock.fn();
  page.input().ref!.current = { focus };
  await page.click("Skip", 1);
  assert.equal(focus.mock.callCount(), 0);
  await page.click("Skip", 0);
  assert.equal(focus.mock.callCount(), 1);
  await check("First");
  await page.click("Next sentence", 0);
  assert.equal(focus.mock.callCount(), 2);
  await check("Another answer");
  page.press("n");
  await setImmediate();
  assert.equal(focus.mock.callCount(), 3);
});

test("only a changed translation gets a new score and comparison", async () => {
  const { page, check, review, submissions } = await practice([0.6, 0.8, 0.9]);
  await check("First");
  await page.click("Try again");
  await check("  First  ");
  assert.equal(review()?.result?.accuracyScore, 0.6);
  assert.equal(review()?.previous, undefined);
  await page.click("Back to editing");
  await check("Second");
  assert.deepEqual(submissions, ["First", "Second"]);
  assert.equal(review()?.result?.accuracyScore, 0.8);
  assert.equal(review()?.previous, 0.6);

  await page.click("Try again");
  page.type("Third");
  await page.click("View last correction");
  assert.equal(review()?.result?.feedback, "Advice 2");
  assert.equal(review()?.previous, 0.6);
  await page.click("Back to editing");
  assert.equal(page.input().value, "Third");
  await page.click("Check answer");
  assert.equal(review()?.result?.accuracyScore, 0.9);
  assert.equal(review()?.previous, 0.8);
  assert.deepEqual(submissions, ["First", "Second", "Third"]);
});

for (const error of ["unavailable", "limited", "offline"] as const) {
  test(`${error} feedback allows resubmission and keeps the last successful score`, async () => {
    const { page, check, review, submissions } = await practice([0.7, error, 0.9]);
    await check("Original");
    await page.click("Try again");
    await check("New answer");
    assert.equal(review()?.result, null);
    const prompt = page.element("prompt").children;
    page.element("switch").onClick!();
    page.element("switch").onClick!();
    assert.equal(page.element("prompt").children, prompt);
    assert.equal(review()?.result, null);
    await page.click("Try again");
    assert.equal(page.input().value, "New answer");
    await page.click("Check answer");
    assert.deepEqual(submissions, ["Original", "New answer", "New answer"]);
    assert.equal(review()?.previous, 0.7);
    assert.equal(review()?.result?.accuracyScore, 0.9);
  });
}

test("the next library sentence accepts the same answer as a new attempt", async () => {
  const { page, check, review, submissions } = await practice([0.8, 0.5]);
  const prompt = page.element("prompt").children;
  await check("Same text");
  await page.click("Next sentence");
  assert.notEqual(page.element("prompt").children, prompt);
  assert.equal(page.button("View last correction"), undefined);
  assert.equal(page.input().value, "");
  await check("Same text");
  assert.deepEqual(submissions, ["Same text", "Same text"]);
  assert.equal(review()?.result?.accuracyScore, 0.5);
  assert.equal(review()?.previous, undefined);
});

test("a failed first check of Japanese input leaves no correction to replay", async () => {
  const { page, check, review, submissions } = await practice(["offline", 0.8]);
  page.element("switch").onClick!();
  const answer = "図書館で勉強します。";
  await check(answer);
  assert.equal(review()?.result, null);
  await page.click("Try again");
  assert.equal(page.button("View last correction"), undefined);
  await page.click("Check answer");
  assert.equal(review()?.result?.accuracyScore, 0.8);
  assert.equal(review()?.previous, undefined);
  await page.click("Try again");
  await check(`　${answer}　`);
  assert.equal(review()?.result?.feedback, "Advice 2");
  assert.deepEqual(submissions, [answer, answer]);
  page.element("switch").onClick!();
  assert.equal(page.button("View last correction"), undefined);
});

test("switching direction preserves a draft hidden behind the last correction", async () => {
  const { page, check, submissions } = await practice([0.8]);
  await check("First answer");
  await page.click("Try again");
  page.type("Unfinished revision");
  await page.click("View last correction");
  page.element("switch").onClick!();
  assert.equal(page.input().value, "");
  page.type("日本語");
  page.element("switch").onClick!();
  assert.equal(page.input().value, "First answer");
  await page.click("Back to editing");
  assert.equal(page.input().value, "Unfinished revision");
  page.element("switch").onClick!();
  assert.equal(page.input().value, "日本語");
  assert.deepEqual(submissions, ["First answer"]);
});
