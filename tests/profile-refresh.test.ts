import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { mountPracticePage } from "./practice-page";

test("only the latest profile request can report an account error", async () => {
  const pending: ((response: Response) => void)[] = [];
  const page = mountPracticePage(new Map([["sj-direction", "jp-to-en"]]), async (url) => {
    if (url === "/api/user-stats")
      return new Promise<Response>((resolve) => pending.push(resolve));
    if (url === "/api/generate-sentence") return new Response(null, { status: 503 });
    assert.equal(url, "/api/correct-translation");
    return Response.json({ accuracyScore: 1, progressUpdate: {} });
  });
  const account = () => Response.json({ rank: "N5", totalAttempts: 1, totalXP: 28 });
  const unavailable = () => new Response(null, { status: 503 });
  const alert = () => page.find((props) => props.role === "alert");

  // Practice can start before the initial account lookup has finished.
  page.type("I drink coffee every morning.");
  await page.click("Check answer");
  pending[1](account());
  await setImmediate();
  pending[0](unavailable());
  await setImmediate();
  assert.equal(alert(), undefined);
  assert.match(String(page.element("account").children), /28/);

  await page.click("Next sentence");
  page.type("I study at the library.");
  await page.click("Check answer");
  pending[2](unavailable());
  await setImmediate();
  assert.ok(alert());

  await page.click("Next sentence");
  page.type("It rained yesterday.");
  await page.click("Check answer");
  pending[3](account());
  await setImmediate();
  assert.equal(alert(), undefined);
});
