import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { NextRequest } from "next/server";
import React from "react";
import { ProfileModal } from "../src/components/ProfileModal";
import { mountPracticePage } from "./practice-page";

type Page = ReturnType<typeof mountPracticePage>;

function text(node: React.ReactNode): string {
  if (Array.isArray(node)) return node.map(text).join("");
  if (React.isValidElement<{ children?: React.ReactNode }>(node))
    return text(node.props.children);
  return typeof node === "string" || typeof node === "number" ? String(node) : "";
}

function openProfile(page: Page) {
  page.element("account").onClick!();
  const props = page.find((p) => "stats" in p);
  assert.ok(props && "stats" in props);
  const dialog = ProfileModal(props as React.ComponentProps<typeof ProfileModal>);
  const buttons = new Map<string, () => void>();
  function visit(node: React.ReactNode) {
    if (!React.isValidElement<{
      children?: React.ReactNode;
      disabled?: boolean;
      onClick?: () => void;
    }>(node)) return;
    if (node.type === "button" && !node.props.disabled && node.props.onClick)
      buttons.set(text(node), node.props.onClick);
    React.Children.forEach(node.props.children, visit);
  }
  visit(dialog);
  return {
    content: text(dialog),
    choose(label: string) {
      const click = buttons.get(label);
      assert.ok(click, label);
      click();
    },
  };
}

test("choose the next exercise from recent results without changing the current answer", async (t) => {
  // Home runs in the practice-page harness. Render the real dialog with its props.
  t.mock.method(React, "useState", (value: unknown) => [value, () => {}]);
  const history: {
    originalLanguage: string;
    targetLanguage: string;
    accuracyScore: number;
    grammarPointsUsed: string[];
  }[] = [];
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
        placementLevel: 25,
        overallLevel: 0,
        grammarMastery: [],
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
  const statsResponse = () =>
    GET(new NextRequest("https://example.test/api/user-stats", {
      headers: { cookie: `${AUTH_COOKIE_NAME}=fictional` },
    }));
  const reading = {
    originalLanguage: "ja", targetLanguage: "en", grammarPointsUsed: [],
  };
  const writing = {
    originalLanguage: "en", targetLanguage: "ja", grammarPointsUsed: [],
  };

  for (const [initial, next, skill, current, target, useLibrary] of [
    ["jp-to-en", "en-to-jp", "writing", reading, writing, false],
    ["en-to-jp", "jp-to-en", "reading", writing, reading, true],
  ] as const) {
    history.length = 0;
    history.push({ ...current, accuracyScore: 1 }, { ...target, accuracyScore: 0.4 });
    const storage = new Map([["sj-direction", initial], ["sj-kana", "off"]]);
    const directions: string[] = [];
    const submissions: Record<string, unknown>[] = [];
    const page = mountPracticePage(storage, async (url, init) => {
      if (url === "/api/user-stats") return statsResponse();
      const body = JSON.parse(String(init.body));
      if (url === "/api/generate-sentence") {
        directions.push(body.translationDirection);
        if (useLibrary) return new Response(null, { status: 503 });
        return Response.json({
          text: "It is hot today.", language: "en",
          expectedTranslations: ["今日は暑いです。"], grammarPointsUsed: [],
        });
      }
      assert.equal(url, "/api/correct-translation");
      submissions.push(body);
      const accuracyScore = submissions.length === 1 ? 1 : 0.8;
      history.unshift({ ...body, accuracyScore });
      return Response.json({ accuracyScore, progressUpdate: { masteryChanges: [] } });
    });
    await setImmediate();
    const prompt = page.element("prompt").children;
    const draft = useLibrary ? "途中です。" : "My draft";
    page.type(draft);
    openProfile(page).choose(`Practice ${skill} next`);
    assert.equal(page.find((p) => "stats" in p), undefined);
    const queued = () => page.find((p) =>
      p.role === "status" && String(p.children).startsWith("Next sentence"),
    );
    assert.equal(
      queued()?.children,
      useLibrary ? "Next sentence · Japanese to English" : "Next sentence · English to Japanese",
    );
    assert.equal(page.input().value, draft);
    assert.equal(page.element("prompt").children, prompt);
    assert.equal(storage.get("sj-direction"), initial);
    assert.deepEqual(directions, []);
    await page.click("Check answer");
    await setImmediate();
    assert.equal(submissions[0].originalLanguage, current.originalLanguage);
    assert.equal(submissions[0].targetLanguage, current.targetLanguage);
    assert.equal(submissions[0].userTranslation, draft);
    if (useLibrary) {
      page.press("n");
      await setImmediate();
    } else await page.click("Next sentence");
    assert.deepEqual(directions, [next]);
    assert.equal(queued(), undefined);
    assert.equal(storage.get("sj-direction"), next);
    assert.equal(page.input().value, "");
    const following = page.element("prompt").children;
    if (useLibrary) assert.match(String(following), /[ぁ-ん一-龯]/);
    else assert.equal(following, "It is hot today.");
    page.type(useLibrary ? "An answer" : "今日は暑いです。");
    await page.click("Check answer");
    await setImmediate();
    assert.equal(submissions[1].originalText, following);
    assert.equal(submissions[1].originalLanguage, target.originalLanguage);
    assert.equal(submissions[1].targetLanguage, target.targetLanguage);
    const profile = openProfile(page);
    assert.ok(profile.content.includes(`Reading Japanese${useLibrary ? 60 : 100}% · 2 attempts`));
    assert.ok(profile.content.includes(`Writing Japanese${useLibrary ? 100 : 60}% · 2 attempts`));
  }

  history.length = 0;
  history.push(...Array(50).fill({ ...reading, accuracyScore: 1 }));
  history.push({ ...writing, accuracyScore: 0.4 });
  const storage = new Map([["sj-direction", "jp-to-en"]]);
  const page = mountPracticePage(storage, async (url) => {
    if (url === "/api/user-stats") return statsResponse();
    throw new Error("Offline");
  });
  await setImmediate();
  const recent = openProfile(page);
  assert.match(recent.content, /Writing JapaneseNo recent attempts/);
  recent.choose("Practice writing next");
  await page.click("Skip");
  assert.equal(storage.get("sj-direction"), "en-to-jp");
  assert.match(String(page.element("prompt").children), /[A-Za-z]/);
  assert.ok(page.button("Auto kana"));
});
