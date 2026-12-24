import assert from "node:assert/strict";
import test from "node:test";
import { practiceScreen } from "./practice-screen";

for (const direction of ["en-to-jp", "jp-to-en"] as const) {
  test(`Tab, Enter and Escape queue は without losing the draft (${direction})`, async t => {
    const { screen, requests } = await practiceScreen(t, direction);
    const draft = direction === "en-to-jp" ? "時間が" : "If I have";
    const profile = await screen.type(draft).click(/N4 ·/);
    assert.equal(profile.focused, profile.button(/^Close$/));

    const onChoice = profile.press("Tab");
    const choice = onChoice.button(/は/);
    assert.equal(onChoice.focused, choice);
    assert.equal(choice["aria-pressed"], false);
    const selected = onChoice.press("Enter");
    const pressed = selected.button(/は/);
    assert.equal(selected.focused, pressed);
    assert.equal(pressed["aria-pressed"], true);
    assert.match(selected.content, /Selected for next sentence/);

    const pending = selected.press("Escape");
    assert.equal(pending.focused, undefined);
    assert.doesNotMatch(pending.content, /Your progress/);
    assert.equal(pending.prompt.children, screen.prompt.children);
    assert.equal(pending.answer, draft);
    assert.match(pending.content, /Next review · は/);
    assert.equal(requests.length, 0);
  });
}
