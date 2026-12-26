import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { NextRequest } from "next/server";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProfileModal } from "../src/components/ProfileModal";
import { mountPracticePage } from "./practice-page";

test("a late reading refresh cannot undo the next writing result", async (t) => {
  const history = [
    { originalLanguage: "ja", targetLanguage: "en", accuracyScore: 1, grammarPointsUsed: [] },
    { originalLanguage: "en", targetLanguage: "ja", accuracyScore: 0.4, grammarPointsUsed: [] },
  ];
  const shared = globalThis as typeof globalThis & { prisma?: unknown };
  const previous = shared.prisma;
  shared.prisma = {
    session: {
      findUnique: () => ({
        userId: "learner", type: "AUTH", expiresAt: new Date(Date.now() + 60000),
      }),
    },
    user: {
      findUnique: () => ({
        placementLevel: 25, overallLevel: 0, grammarMastery: [],
        _count: { practiceAttempts: history.length },
        practiceAttempts: history.slice(0, 50),
      }),
    },
    practiceAttempt: { findMany: () => history },
  };
  t.after(() => {
    if (previous === undefined) delete shared.prisma;
    else shared.prisma = previous;
  });
  const { AUTH_COOKIE_NAME } = await import("../src/lib/auth");
  const { GET } = await import("../src/app/api/user-stats/route");
  const release: (() => void)[] = [];
  const storage = new Map([["sj-direction", "jp-to-en"], ["sj-kana", "off"]]);
  const page = mountPracticePage(storage, async (url, init) => {
    if (url === "/api/user-stats") {
      const response = await GET(new NextRequest("https://example.test/api/user-stats", {
        headers: { cookie: `${AUTH_COOKIE_NAME}=fictional` },
      }));
      if (history.length > 2)
        await new Promise<void>((resolve) => release.push(resolve));
      return response;
    }
    if (url === "/api/generate-sentence") return new Response(null, { status: 503 });
    assert.equal(url, "/api/correct-translation");
    const body = JSON.parse(String(init.body));
    const score = history.length === 2 ? 1 : 0.8;
    history.unshift({ ...body, accuracyScore: score });
    return Response.json({ accuracyScore: score, progressUpdate: {} });
  });
  function openProfile() {
    page.element("account").onClick!();
    const props = page.find((p) => "stats" in p);
    assert.ok(props && "stats" in props);
    return props as ComponentProps<typeof ProfileModal>;
  }
  function readProfile() {
    const props = openProfile();
    const content = renderToStaticMarkup(createElement(ProfileModal, props))
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ");
    props.onClose();
    return content;
  }

  await setImmediate();
  page.type("It rained yesterday.");
  openProfile().onChooseDirection!("en-to-jp");
  assert.equal(page.input().value, "It rained yesterday.");
  await page.click("Check answer");
  await setImmediate();
  await page.click("Next sentence");
  page.type("今日は暑いです。");
  await page.click("Check answer");
  await setImmediate();
  assert.equal(release.length, 2);
  release[1]();
  await setImmediate();
  assert.match(readProfile(), /Writing Japanese 60% · 2 attempts/);
  release[0]();
  await setImmediate();

  const content = readProfile();
  assert.match(content, /Writing Japanese 60% · 2 attempts/);
  assert.match(content, /Reading Japanese 100% · 2 attempts/);
  assert.match(content, /4 attempts 80% accuracy/);
});
