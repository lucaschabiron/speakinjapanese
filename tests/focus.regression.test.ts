import assert from "node:assert/strict";
import test from "node:test";
import { practiceCorpus } from "../src/data/practiceCorpus";
import { practiceScreen } from "./practice-screen";

for (const direction of ["en-to-jp", "jp-to-en"] as const) {
  test(`N4 can choose は for the next translation without generation (${direction})`, async t => {
    const { screen, requests } = await practiceScreen(t, direction);
    const writing = direction === "en-to-jp";
    const source = (item: (typeof practiceCorpus)[number]) =>
      writing ? item.english[0] : item.japanese;
    const draft = writing ? "時間が" : "If I have";
    const profile = await screen.type(draft).click(/N4 ·/);
    const chosen = await profile.click(/は/);
    const pending = await chosen.click(/^Close$/);
    assert.equal(pending.answer, draft);
    assert.equal(pending.prompt.children, screen.prompt.children);
    assert.match(pending.content, /Next review.*は/);
    assert.equal(requests.length, 0);

    const focused = await pending.click(/^Skip$/);
    assert.notEqual(focused.prompt.children, screen.prompt.children);
    const item = practiceCorpus.find(entry => source(entry) === focused.prompt.children);
    assert.ok(item, "The next prompt should come from the practice library");
    assert.ok(item.grammarPointsUsed.includes("particle_wa"));
    assert.equal(focused.prompt.lang, writing ? "en" : "ja");
    assert.equal(focused.answer, "");

    const answer = writing ? item.japanese : item.english[0];
    const review = await focused.type(answer).click(/Check answer/);
    assert.match(review.content, /100% · Excellent!/);
    assert.match(review.content, /Your translation conveys the full meaning\./);
    assert.match(review.content, /\+28 XP.*は \(wa\) particle \+4 mastery/);
    assert.ok(review.content.includes("Suggested translation " + answer));
    assert.deepEqual(requests, [{
      path: "/api/correct-translation",
      body: {
        originalText: source(item),
        originalLanguage: writing ? "en" : "ja",
        targetLanguage: writing ? "ja" : "en",
        userTranslation: answer,
        grammarPointsUsed: item.grammarPointsUsed,
        expectedTranslations: writing ? [item.japanese] : item.english,
      },
    }]);
    const resumed = await review.click(/Next sentence/);
    assert.doesNotMatch(resumed.content, /Next review|Excellent!/);
    assert.equal(requests.at(-1)?.path, "/api/generate-sentence");
    assert.deepEqual(requests.at(-1)?.body, { translationDirection: direction, userLevel: 40 });
    assert.ok(practiceCorpus.some(entry =>
      entry.id.startsWith("n4-") && source(entry) === resumed.prompt.children,
    ));
  });
}
