import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Review } from "../src/components/Review";
import { practiceCorpus } from "../src/data/practiceCorpus";
import type { TranslationCorrectionRequest } from "../src/lib/openai";
import { PLACEMENT_STORAGE_KEY } from "../src/lib/placement";
import { mountPracticePage } from "./practice-page";

function notes(props: ComponentProps<typeof Review>) {
  const html = renderToStaticMarkup(createElement(Review, props));
  return html.split("Grammar notes")[1].split("</details>")[0];
}

for (const direction of ["jp-to-en", "en-to-jp"] as const) {
  test(`${direction} keeps notes with the exercise through replay, failure and retry`, async () => {
    const submissions: TranslationCorrectionRequest[] = [];
    let offline = false;
    const page = mountPracticePage(
      new Map([
        ["sj-direction", direction],
        ["sj-kana", "off"],
        [PLACEMENT_STORAGE_KEY, JSON.stringify({ level: 55 })],
      ]),
      async (url, init) => {
        if (url === "/api/user-stats") return new Response(null, { status: 401 });
        if (url === "/api/generate-sentence") return new Response(null, { status: 503 });
        assert.equal(url, "/api/correct-translation");
        submissions.push(JSON.parse(String(init.body)));
        if (offline) throw new Error("Offline");
        return Response.json({
          accuracyScore: 0.8,
          meaningScore: 0.8,
          grammarScore: 0.8,
          naturalnessScore: 0.8,
          feedback: "Good work.",
          strengths: [],
          grammarFeedback: [],
          suggestions: [],
        });
      },
    );
    await setImmediate();
    function review() {
      const props = page.find((p) => p.result !== undefined) as
        | ComponentProps<typeof Review>
        | undefined;
      assert.ok(props);
      return props;
    }

    const reading = direction === "jp-to-en";
    const exercises = practiceCorpus.filter((item) => item.id.startsWith("n3-"));
    const verbs = ["聞かれました", "食べさせようとします", "掃除させられました"];
    for (const item of exercises) {
      const prompt = reading ? item.japanese : item.english[0];
      assert.equal(page.element("prompt").children, prompt);
      const verb = verbs.find((form) => item.japanese.includes(form));
      if (!verb) {
        await page.click("Skip");
        continue;
      }
      const answer = reading ? item.english[0] : item.japanese;
      offline = verb === "掃除させられました";
      page.type(answer);
      await page.click("Check answer");
      const current = notes(review());
      for (const form of verbs) assert.equal(current.includes(form), form === verb);
      assert.doesNotMatch(current, /に \(ni\) particle/);
      if (offline) {
        assert.equal(review().result, null);
        assert.match(current, /forced to clean/i);
        await page.click("Try again");
        assert.equal(page.input().value, answer);
        offline = false;
        await page.click("Check answer");
        assert.deepEqual(submissions.at(-1), submissions.at(-2));
        assert.equal(notes(review()), current);
      }
      assert.ok(review().result);
      const count = submissions.length;
      await page.click("Try again");
      await page.click("View last correction");
      assert.equal(notes(review()), current);
      await page.click("Next sentence", 0);
      assert.equal(submissions.length, count);
      assert.equal(page.input().value, "");
      assert.equal(page.find((p) => p.result !== undefined), undefined);
      assert.equal(page.button("View last correction"), undefined);
    }
    assert.deepEqual(submissions.map((s) => s.grammarPointsUsed), [
      ["passive_form", "particle_wo"],
      ["causative_form", "volitional", "particle_wo"],
      ["causative_passive"],
      ["causative_passive"],
    ]);
  });
}

test("a different passive sentence keeps the general example", () => {
  const general = notes({
    sentence: {
      language: "ja",
      text: "友達に招待されました。",
      expectedTranslations: ["I was invited by a friend."],
      grammarPointsUsed: ["passive_form"],
      difficulty: 5,
    },
    result: null,
    note: "",
  });
  assert.match(general, /食べられる/);
  assert.doesNotMatch(general, /先生に|聞かれました|teacher/i);
});
