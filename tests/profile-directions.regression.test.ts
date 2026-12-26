import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProfileModal } from "../src/components/ProfileModal";

function attempt(originalLanguage: "ja" | "en", accuracyScore: number) {
  return {
    originalLanguage,
    targetLanguage: originalLanguage === "ja" ? "en" : "ja",
    accuracyScore,
    grammarPointsUsed: [],
    createdAt: new Date(),
  };
}

test("equal overall accuracy reveals opposite strengths in the profile", async (t) => {
  // The store returns newest first and only the fields requested by the query.
  let history = [attempt("ja", 1), attempt("en", 0.4)];
  type Query = {
    include: { practiceAttempts: { take: number; select: Record<string, boolean> } };
  };
  const shared = globalThis as typeof globalThis & { prisma?: unknown };
  const previous = shared.prisma;
  shared.prisma = {
    session: {
      findUnique: () => ({
        userId: "learner",
        type: "AUTH",
        expiresAt: new Date(Date.now() + 60000),
      }),
    },
    user: {
      findUnique({ include: { practiceAttempts: query } }: Query) {
        return {
          grammarMastery: [],
          placementLevel: 25,
          overallLevel: 0,
          _count: { practiceAttempts: history.length },
          practiceAttempts: history.slice(0, query.take).map((row) =>
            Object.fromEntries(Object.entries(row).filter(([key]) => query.select[key])),
          ),
        };
      },
    },
    practiceAttempt: { findMany: () => history },
  };
  t.after(() => {
    if (previous === undefined) delete shared.prisma;
    else shared.prisma = previous;
  });
  const { AUTH_COOKIE_NAME } = await import("../src/lib/auth");
  const { GET } = await import("../src/app/api/user-stats/route");
  async function profile() {
    const response = await GET(new NextRequest("https://example.test/api/user-stats", {
      headers: { cookie: `${AUTH_COOKIE_NAME}=fictional` },
    }));
    assert.equal(response.status, 200);
    const stats = await response.json();
    return renderToStaticMarkup(createElement(ProfileModal, { stats, onClose() {} }))
      .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  }

  const first = await profile();
  assert.match(first, /70% accuracy/);
  assert.match(first, /Reading Japanese 100% · 1 attempt\b/);
  assert.match(first, /Writing Japanese 40% · 1 attempt\b/);

  history.unshift(attempt("en", 0.8));
  const updated = await profile();
  assert.match(updated, /73% accuracy/);
  assert.match(updated, /Reading Japanese 100% · 1 attempt\b/);
  assert.match(updated, /Writing Japanese 60% · 2 attempts/);

  history = [attempt("ja", 0.4), attempt("en", 1)];
  const opposite = await profile();
  assert.match(opposite, /70% accuracy/);
  assert.match(opposite, /Reading Japanese 40% · 1 attempt\b/);
  assert.match(opposite, /Writing Japanese 100% · 1 attempt\b/);

  history = [...Array(50).fill(attempt("ja", 0)), attempt("en", 1)];
  const recent = await profile();
  assert.match(recent, /51 attempts 0% accuracy \(last 50\)/);
  assert.match(recent, /Reading Japanese 0% · 50 attempts/);
  assert.match(recent, /Writing Japanese No recent attempts/);
});
