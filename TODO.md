# Product TODO

This is the working product plan for turning `speakinjapanese.me` into a stronger Japanese practice tool without trying to rebuild everything at once.

## Immediate Product Fixes

- [x] Remove the feeling of being spoiled before the first answer.
- [x] Keep hints hidden by default everywhere.
- [x] Make hints progressive: first hint, second hint, stronger hint.
- [x] Make sure target grammar is only revealed after the first submission.
- [ ] Keep the sentence card focused on the prompt, not on metadata.
- [ ] Keep the correction flow fast and obvious on mobile.
- [ ] Check that EN -> JP input feels safe and understandable.
- [ ] Replace any remaining confusing internal wording in the UI.
- [x] Remove leftover difficulty-based UI and copy completely.

## Core Practice Loop

- [x] Refine the main loop to be: see sentence -> answer -> get feedback -> retry once -> continue.
- [ ] Keep the answer box available after feedback instead of treating the attempt as finished immediately.
- [x] Add a dedicated `Try Again` / `Revise Answer` state that feels intentional.
- [ ] Show what improved after a retry compared with the first answer.
- [ ] Prevent the feedback view from feeling like a dead end.
- [ ] Make `Next Sentence` feel like a continuation of learning, not a reset.
- [ ] Consider adding keyboard-first flow improvements for power users.
- [ ] Make the flow smoother when a user is doing many reps in a row.

## Feedback Quality

- [x] Replace generic praise with more diagnostic feedback.
- [x] Split correction feedback into clearer buckets:
  - meaning
  - grammar
  - naturalness
- [x] Show what the learner got right before focusing on mistakes.
- [ ] Show what changed between the learner answer and the suggested answer.
- [ ] Make grammar notes shorter and more actionable.
- [ ] Avoid too much teacher-like text when one concrete correction would do.
- [ ] Improve EN -> JP feedback so variation is accepted while still correcting real mistakes.
- [ ] Make feedback more consistent between AI and fallback modes.
- [ ] Add internal tests/evals for common correction cases.

## Progression Model Redesign

- [ ] Move the product toward grammar-point-centered progression.
- [ ] Treat grammar point mastery as the primary form of progress.
- [ ] Keep generic XP only as secondary motivation, not as the core learning model.
- [ ] Introduce a user-facing `rank` based on JLPT bands: `N5`, `N4`, `N3`, `N2`, `N1`.
- [ ] Define what it means to have "mastered" a grammar point.
- [ ] Let grammar-point XP/mastery go up and down based on performance.
- [ ] Make rank progression depend on mastery coverage of the current rank.
- [ ] Do not hard-lock higher-rank grammar when lower-rank grammar is weak.
- [ ] Support next-rank previews while still keeping the user anchored in their current rank.
- [ ] Revisit the current `overallLevel` model and de-emphasize or replace it.

## Rank + Grammar Mastery Rules

- [ ] Design a clear promotion rule from `N5` to `N4`, `N4` to `N3`, etc.
- [ ] Example to evaluate: promote when ~80% of current-rank points are at or above mastery threshold.
- [ ] Make sure a few weak points do not completely block progression forever.
- [ ] Define thresholds for:
  - learning
  - familiar
  - strong
  - mastered
- [ ] Show current rank progress as `mastered points / total points in rank`.
- [ ] Show which grammar points are dragging the current rank down.
- [ ] Show which next-rank points are being previewed.
- [ ] Let users understand why they are still considered `N5` or `N4`.

## Adaptive Learning Improvements

- [ ] Rewrite adaptive selection around rank + weak points instead of abstract overall level.
- [ ] Pull most sentences from the current rank.
- [ ] Sprinkle in weak-point review from lower/current ranks.
- [ ] Add small amounts of next-rank preview content.
- [ ] Avoid repeating the exact same grammar point too often in a short session.
- [ ] Consider recency/forgetting in point selection.
- [ ] Build a lightweight review queue from recent mistakes.
- [ ] Prefer grammar points the user is close to stabilizing.
- [ ] Avoid overly random sentence selection that feels noisy.

## "Not Starting From Scratch" Onboarding

- [x] Add a visible onboarding choice for learners who already know some Japanese.
- [x] Create a button or CTA such as `I already know some Japanese` or `Not starting from scratch`.
- [x] Put that CTA near the first-use experience, not buried in settings.
- [x] Decide whether the CTA is available for anonymous users, authenticated users, or both.
- [x] When clicked, let users self-identify roughly where they are:
  - complete beginner
  - know some basics
  - around N5
  - around N4
  - around N3+
- [x] Offer a lightweight placement path rather than a long setup wizard.
- [x] Best first version: a short placement mini-test using a handful of sentences across levels.
- [ ] Alternative first version: self-assessment with optional confirmation questions.
- [x] Use the result to initialize starting rank and seed grammar mastery.
- [ ] Do not mark everything in a rank as mastered from self-report alone.
- [ ] Seed grammar points with moderate starting mastery rather than full mastery.
- [x] Make it easy to redo placement later from profile/settings.
- [ ] Explain clearly that this changes the starting point, not the learner's permanent label.

## Session Motivation

- [ ] Make improvement visible immediately after each answer.
- [ ] Show small gains like `+XP` and `+mastery` inline.
- [ ] Add `you improved on...` messaging after answers.
- [ ] Add `review next...` suggestions after weak attempts.
- [ ] Add a session summary after a few sentences.
- [ ] Show streak-like concepts only if they reinforce actual practice, not vanity metrics.
- [ ] Consider micro-goals like `3 more reps on particles today`.
- [ ] Make the learner feel momentum within a single session.

## Profile / Progress UI

- [ ] Replace generic `Level X` framing with rank + grammar mastery framing.
- [ ] Show current rank prominently in the profile.
- [ ] Show rank completion percent.
- [ ] Show mastered grammar points vs total grammar points in the rank.
- [ ] Show recently improved points.
- [ ] Show weak points that need review.
- [ ] Show current focus recommendations.
- [ ] Show recent trend, not just lifetime averages.
- [ ] Make the profile useful as a study dashboard, not just a stats modal.

## Grammar Selection UX

- [ ] Explain the difference between adaptive mode and manual mode.
- [ ] Add grammar drill presets instead of only a long checklist.
- [ ] Candidate presets:
  - review weak points
  - particles drill
  - N5 essentials
  - N4 verbs
  - conditionals
- [ ] Mark grammar points as `review`, `current`, `preview`, or `advanced`.
- [ ] Make manual selection feel less like admin UI.
- [ ] Reduce friction in choosing a focused study path.

## Sentence Quality

- [ ] Improve sentence generation prompts so sentences feel more natural and pedagogically useful.
- [ ] Make sure each sentence has a clear learning purpose.
- [ ] Avoid sentences that are too vague or too easy to game.
- [ ] Improve topic variety while keeping examples practical.
- [ ] Make EN -> JP prompts natural and not overly literal.
- [ ] Build a stronger fallback sentence corpus over time.
- [ ] Tag corpus items more intentionally by grammar target and teaching goal.

## Input UX

- [ ] Add small helper text for EN -> JP mode.
- [ ] Example helper copy: `Kana and kanji are both okay.`
- [ ] Example helper copy: `Use your Japanese IME if you have one enabled.`
- [ ] Reduce anxiety around there being only one acceptable answer.
- [ ] Make accepted variation more explicit.
- [ ] Improve textarea ergonomics for longer answers.

## Auth / Value Communication

- [ ] Reframe sign-in as unlocking a personalized study path.
- [ ] Explain the value of progress tracking more clearly.
- [ ] Explain adaptive learning more clearly.
- [ ] Explain saved mastery and higher limits more clearly.
- [ ] Make the auth modal feel like part of the learning story, not just account plumbing.

## Free vs Authenticated Experience

- [ ] Revisit current anonymous rate limiting.
- [ ] Consider limiting complete practice rounds rather than each API step separately.
- [ ] Make sure new users can meaningfully try the product before hitting friction.
- [ ] Keep paid/auth upsell from interrupting the core learning loop too early.

## Technical / Data Tasks Needed For The Bigger Product Shift

- [ ] Review Prisma schema for user progression fields.
- [ ] Decide how to model `rank` in the database.
- [ ] Decide how to store grammar-point XP or mastery history.
- [ ] Decide whether to keep `overallLevel` for internal use, migration only, or remove it.
- [ ] Update stats API to expose rank-centric progress.
- [ ] Update adaptive selection code to use rank-centric signals.
- [ ] Add migrations carefully so existing users are preserved.
- [ ] Create a migration strategy from old progress fields to new ones.

## Quality / Testing

- [ ] Add smoke tests for the main practice loop.
- [ ] Add tests for sentence generation fallback behavior.
- [ ] Add tests for translation correction fallback behavior.
- [ ] Add tests for adaptive grammar selection.
- [ ] Add tests for rank progression rules once implemented.
- [ ] Add tests for onboarding / placement behavior.
- [ ] Add prompt or eval fixtures for common Japanese learning scenarios.

## Suggested Shipping Order

- [ ] Ship easy UX wins first:
  - hidden hints
  - grammar reveal after first answer
  - retry loop
  - cleaner progress messages
- [x] Then improve feedback clarity.
- [ ] Then introduce rank-first progress UI.
- [x] Then add the `Not starting from scratch` onboarding path.
- [ ] Then redesign adaptive learning around rank + grammar mastery.
- [ ] Then clean up old progression concepts and data structures.
