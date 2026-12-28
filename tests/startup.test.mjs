import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { require as tsxRequire } from "tsx/cjs/api";

// Use the real page callbacks both in the TS suite and with node --test.
const { mountPracticePage } = tsxRequire("./practice-page.ts", import.meta.url);
const { practiceSentence } = tsxRequire("../src/lib/practice.ts", import.meta.url);

for (const mode of ["jp-to-en", "en-to-jp"]) {
  test(`restore ${mode} and the saved level when the account check fails`, async () => {
    const requests = [];
    const storage = new Map([
      ["sj-direction", mode],
      ["sj-kana", "off"],
      ["sj-placement-result", JSON.stringify({ level: 75 })],
    ]);
    const page = mountPracticePage(storage, async (url) => {
      requests.push(url);
      throw new Error("Offline");
    });

    assert.equal(page.element("prompt").children, "Loading sentence…");
    assert.equal(page.input().readOnly, true);
    if (mode === "en-to-jp")
      assert.equal(page.element("kana")["aria-checked"], false);

    await setImmediate();
    assert.ok(page.find((props) => props.role === "alert"));
    assert.equal(page.element("prompt").children, practiceSentence(mode, 75, 0).text);
    assert.equal(page.input().readOnly, false);
    assert.deepEqual(requests, ["/api/user-stats"]);
  });
}
