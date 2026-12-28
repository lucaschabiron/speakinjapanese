import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { mountPracticePage } from "./practice-page";

test("an untouched exercise adopts the profile rank without revealing hints", async () => {
  const page = mountPracticePage(new Map(), async () =>
    Response.json({ rank: "N3", placementLevel: 55, totalAttempts: 0, totalXP: 0 }),
  );
  assert.equal(page.element("prompt").children, "I drink coffee every morning.");
  await setImmediate();
  assert.match(String(page.element("account").children), /N3/);
  assert.equal(
    page.element("prompt").children,
    "He does nothing but play without doing his homework.",
  );
  assert.ok(page.button("Hint"));
  assert.equal(page.find((p) => p.className === "note mb-4"), undefined);
});
