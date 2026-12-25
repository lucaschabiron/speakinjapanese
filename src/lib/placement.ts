export const PLACEMENT_STORAGE_KEY = "sj-placement-result";
export const PLACEMENT_ANSWERS_STORAGE_KEY = "sj-placement-answers";

export interface PlacementResult {
  level: number;
  label: string;
}

export const defaultPlacement: PlacementResult = {
  level: 25,
  label: "N5 foundations",
};

export type PlacementAnswerRecord = {
  questionId: string;
  isCorrect: boolean;
  skipped: boolean;
};

export type PlacementFeedback = PlacementAnswerRecord & {
  example: string;
};

export const stages = [
  { rank: "N5", level: 30 },
  { rank: "N4", level: 40 },
  { rank: "N3", level: 55 },
  { rank: "N2", level: 70 },
  { rank: "N1", level: 85 },
] as const;

export const stageSize = 4;
export const answerLimit = 350;

function question(
  id: string,
  target: "en" | "ja",
  prompt: string,
  grammarPointId: string,
) {
  return { id, target, prompt, grammarPointId };
}

// Each round samples comprehension and production with different source sentences.
// Keep the reference translations and grading criteria on the server.
export const placementQuestionBank = [
  question("n5-a", "en", "昨日は学校に行きませんでした。", "negative_past"),
  question(
    "n5-b",
    "ja",
    "I read a book at the library every Saturday.",
    "particle_de",
  ),
  question(
    "n5-c",
    "en",
    "このかばんはあまり高くなかったです。",
    "i_adjectives",
  ),
  question("n5-d", "ja", "I bought two apples yesterday.", "past_tense"),

  question("n4-a", "en", "家に帰ってから、宿題をします。", "te_form"),
  question(
    "n4-b",
    "ja",
    "If it rains tomorrow, let's go by bus.",
    "conditional_tara",
  ),
  question("n4-c", "en", "兄は三年前から大阪に住んでいます。", "te_iru"),
  question(
    "n4-d",
    "ja",
    "I can read this kanji, but I can't write it.",
    "potential_form",
  ),

  question("n3-a", "en", "弟に大切な写真を消されてしまった。", "passive_form"),
  question(
    "n3-b",
    "ja",
    "Even though I left home early, I missed the train.",
    "noni",
  ),
  question("n3-c", "en", "店長に閉店後も働かされた。", "causative_passive"),
  question(
    "n3-d",
    "ja",
    "My parents made me practice the piano every day.",
    "causative_form",
  ),

  question("n2-a", "en", "安ければ売れるというわけではない。", "wake"),
  question(
    "n2-b",
    "ja",
    "I had no choice but to tell him the truth, even though I didn't want to.",
    "wake",
  ),
  question(
    "n2-c",
    "en",
    "あと一歩で契約が成立するところだったが、先方が急に条件を変えた。",
    "tokoro",
  ),
  question(
    "n2-d",
    "ja",
    "I will review the documents you sent and contact you by tomorrow. (Politely, to a client)",
    "humble_keigo",
  ),

  question(
    "n1-a",
    "en",
    "理由のいかんを問わず、期限を過ぎての申請は一切認められない。",
    "literary_forms",
  ),
  question(
    "n1-b",
    "ja",
    "Even if we were to start over now, there is no way we could meet the deadline.",
    "advanced_conditionals",
  ),
  question(
    "n1-c",
    "en",
    "責任者ともなれば、知らなかったでは済まされない。",
    "advanced_conditionals",
  ),
  question(
    "n1-d",
    "ja",
    "I apologize for the inconvenience. Would you please review the attached quotation? (Formal email)",
    "business_keigo",
  ),
];

export function stageQuestions(stage: number) {
  return placementQuestionBank.slice(
    stage * stageSize,
    (stage + 1) * stageSize,
  );
}

const MIN_LEVEL = 10;
const MAX_LEVEL = 90;

function clampLevel(level: number): number {
  return Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, Math.round(level)));
}

export function placementRank(level: number) {
  if (level >= 85) return "N1";
  if (level >= 70) return "N2";
  if (level >= 55) return "N3";
  if (level >= 40) return "N4";
  return "N5";
}

export function getPlacementLabel(level: number): string {
  return level <= 25
    ? defaultPlacement.label
    : `JLPT ${placementRank(level)} practice`;
}

export function getPlacementResult(level: number): PlacementResult {
  const normalized = clampLevel(level);
  return {
    level: normalized,
    label: getPlacementLabel(normalized),
  };
}

export function readPlacementResult(
  raw: string | null | undefined,
): PlacementResult {
  if (!raw) return defaultPlacement;

  try {
    const parsed = JSON.parse(raw) as Partial<PlacementResult>;
    if (typeof parsed.level === "number") {
      return getPlacementResult(parsed.level);
    }
  } catch {
    const numeric = Number(raw);
    if (Number.isFinite(numeric)) {
      return getPlacementResult(numeric);
    }
  }

  return defaultPlacement;
}

export function serializePlacementResult(result: PlacementResult): string {
  return JSON.stringify(getPlacementResult(result.level));
}

// No global average. Advanced rounds also require both Japanese productions.
export function passedStage(stage: number, answers: PlacementAnswerRecord[]) {
  const questions = stageQuestions(stage);
  return (
    questions.length === stageSize &&
    answers.length === stageSize &&
    answers.every((answer, i) => answer.questionId === questions[i].id) &&
    answers.filter((a) => a.isCorrect).length >= 3 &&
    (stages[stage].level < 70 ||
      questions.every((q, i) => q.target !== "ja" || answers[i].isCorrect))
  );
}

// Only accept complete rounds in bank order. A failed round ends the test.
// Strip feedback and learner text before storing or syncing to an account.
export function parsePlacementAnswers(
  value: unknown,
): PlacementAnswerRecord[] | null {
  if (
    !Array.isArray(value) ||
    !value.length ||
    value.length > placementQuestionBank.length ||
    value.length % stageSize
  )
    return null;
  const records: PlacementAnswerRecord[] = [];
  for (const [i, item] of value.entries()) {
    if (
      item?.questionId !== placementQuestionBank[i].id ||
      typeof item.isCorrect !== "boolean" ||
      typeof item.skipped !== "boolean" ||
      (item.skipped && item.isCorrect)
    )
      return null;
    records.push({
      questionId: item.questionId,
      isCorrect: item.isCorrect,
      skipped: item.skipped,
    });
    if (records.length % stageSize === 0) {
      const completed = records.length / stageSize;
      const done =
        !passedStage(completed - 1, records.slice(-stageSize)) ||
        completed === stages.length;
      if (done !== (records.length === value.length)) return null;
    }
  }
  return records;
}

export function finalizePlacementResult(
  answers: PlacementAnswerRecord[],
): PlacementResult {
  if (!parsePlacementAnswers(answers)) return defaultPlacement;
  let level = 20;
  for (const [index, stage] of stages.entries()) {
    const round = answers.slice(index * stageSize, (index + 1) * stageSize);
    if (!passedStage(index, round)) break;
    level = stage.level;
  }
  return getPlacementResult(level);
}

export function readPlacementAnswers(
  raw: string | null | undefined,
): PlacementAnswerRecord[] {
  try {
    return raw ? (parsePlacementAnswers(JSON.parse(raw)) ?? []) : [];
  } catch {
    return [];
  }
}

export function serializePlacementAnswers(answers: PlacementAnswerRecord[]) {
  return JSON.stringify(parsePlacementAnswers(answers) ?? []);
}

export function derivePlacementSeeds(answers: PlacementAnswerRecord[]) {
  const observations = new Map<string, number[]>();
  for (const [i, answer] of (parsePlacementAnswers(answers) ?? []).entries()) {
    if (answer.skipped) continue;
    const id = placementQuestionBank[i].grammarPointId;
    const scores = observations.get(id) ?? [];
    scores.push(Number(answer.isCorrect));
    observations.set(id, scores);
  }
  return Array.from(observations, ([grammarPointId, scores]) => {
    const accuracy =
      scores.reduce((sum, score) => sum + score, 0) / scores.length;
    return {
      grammarPointId,
      attempts: scores.length,
      accuracy,
      masteryLevel: Math.round(10 + 45 * accuracy),
    };
  });
}
