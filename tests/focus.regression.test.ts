import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import React, { type ComponentProps } from "react";
import { ProfileModal } from "../src/components/ProfileModal";
import { practiceCorpus } from "../src/data/practiceCorpus";
import { practiceSentence } from "../src/lib/practice";
import { mountPracticePage } from "./practice-page";

test("a promoted learner can open a local たら exercise from Focus next by keyboard", async (t) => {
  const requests: string[] = [];
  const page = mountPracticePage(new Map([["sj-direction", "jp-to-en"]]), async (url) => {
    requests.push(url);
    return Response.json({
      rank: "N3",
      placementLevel: 40,
      totalAttempts: 10,
      totalXP: 240,
      averageAccuracy: 0.8,
      level: 2,
      levelInfo: { progressPercent: 50, xpToNextLevel: 142 },
      rankProgress: { masteredPoints: 0, totalPoints: 7 },
      weakGrammarPoints: [{
        id: "conditional_tara", name: "たら conditional", jlptLevel: "N4",
        masteryLevel: 77, attempts: 10,
      }],
      strongGrammarPoints: [],
      draggingGrammarPoints: [],
      nextRankPreviewPoints: [],
    });
  });
  await setImmediate();
  const original = page.element("prompt").children;
  page.element("account").onClick!();
  const modal = page.find((props) => "stats" in props) as
    | ComponentProps<typeof ProfileModal>
    | undefined;
  assert.ok(modal);

  // Shallow render the real profile with the props supplied by Home.
  t.mock.method(React, "useState", (initial: unknown) => [initial, () => {}]);
  type Button = ComponentProps<"button">;
  const buttons: Button[] = [];
  function visit(node: React.ReactNode) {
    if (!React.isValidElement<Button>(node)) return;
    if (node.type === "button" && !node.props.disabled) buttons.push(node.props);
    React.Children.forEach(node.props.children, visit);
  }
  visit(ProfileModal(modal));
  const action = buttons.find((button) => button["aria-label"]?.includes("たら"));
  assert.ok(action, "Focus next should offer a practice button for たら");
  // Native keyboard activation dispatches a click with detail zero.
  action.onClick!({ detail: 0 } as React.MouseEvent<HTMLButtonElement>);
  const prompt = page.element("prompt").children;
  assert.notEqual(prompt, original);
  assert.ok(practiceCorpus.some((item) =>
    item.japanese === prompt && item.grammarPointsUsed.includes("conditional_tara"),
  ));
  assert.ok(
    practiceCorpus.some((_, index) => practiceSentence("jp-to-en", 40, index).text === prompt),
    "The selected sentence should be available in the local N4 exercises",
  );
  assert.equal(page.find((props) => "stats" in props), undefined);
  assert.deepEqual(requests, ["/api/user-stats"]);
});
