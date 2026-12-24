export const PLACEMENT_STORAGE_KEY = "sj-placement-result";
export const PLACEMENT_ANSWERS_STORAGE_KEY = "sj-placement-answers";

export interface PlacementResult {
  level: number;
  label: string;
}

export interface PlacementQuestionChoice {
  id: string;
  text: string;
  isCorrect: boolean;
}

export interface PlacementQuestion {
  id: string;
  difficulty: number;
  grammarFocus: string;
  grammarPointIds: string[];
  prompt: string;
  choiceLanguage: "en" | "ja";
  choices: PlacementQuestionChoice[];
}

export interface PlacementAnswerRecord {
  questionId: string;
  difficulty: number;
  isCorrect: boolean;
}

export interface PlacementSeed {
  grammarPointId: string;
  accuracy: number;
  attempts: number;
  masteryLevel: number;
}

export const defaultPlacement: PlacementResult = {
  level: 25,
  label: "Complete beginner",
};

export const placementQuestionBank: PlacementQuestion[] = [
  {
    id: "q1",
    difficulty: 15,
    grammarFocus: "copula / basic sentence meaning",
    grammarPointIds: ["desu_dearu"],
    prompt: "What does `私は学生です。` mean?",
    choiceLanguage: "en",
    choices: [
      { id: "a", text: "I am a student.", isCorrect: true },
      { id: "b", text: "The student is me.", isCorrect: false },
      { id: "c", text: "I study every day.", isCorrect: false },
      { id: "d", text: "This is a student.", isCorrect: false },
    ],
  },
  {
    id: "q2",
    difficulty: 20,
    grammarFocus: "particles は / を",
    grammarPointIds: ["particle_wa", "particle_wo"],
    prompt: "Which sentence means `I drink water`?",
    choiceLanguage: "ja",
    choices: [
      { id: "a", text: "私は水を飲みます。", isCorrect: true },
      { id: "b", text: "私は水が飲みます。", isCorrect: false },
      { id: "c", text: "私を水は飲みます。", isCorrect: false },
      { id: "d", text: "水は私を飲みます。", isCorrect: false },
    ],
  },
  {
    id: "q3",
    difficulty: 25,
    grammarFocus: "past tense",
    grammarPointIds: ["past_tense"],
    prompt: "What does `昨日は雨でした。` mean?",
    choiceLanguage: "en",
    choices: [
      { id: "a", text: "It was rainy yesterday.", isCorrect: true },
      { id: "b", text: "It will rain tomorrow.", isCorrect: false },
      { id: "c", text: "Yesterday I saw the rain.", isCorrect: false },
      { id: "d", text: "The rain is yesterday.", isCorrect: false },
    ],
  },
  {
    id: "q4",
    difficulty: 30,
    grammarFocus: "time and destination particles",
    grammarPointIds: ["particle_ni"],
    prompt: "Which sentence means `I went to school at eight`?",
    choiceLanguage: "ja",
    choices: [
      { id: "a", text: "八時に学校へ行きました。", isCorrect: true },
      { id: "b", text: "学校で八時を行きました。", isCorrect: false },
      { id: "c", text: "八時が学校に行きます。", isCorrect: false },
      { id: "d", text: "学校に八時をでした。", isCorrect: false },
    ],
  },
  {
    id: "q5",
    difficulty: 35,
    grammarFocus: "negative polite form",
    grammarPointIds: ["negative_present"],
    prompt: "Which is the most natural translation of `I don't drink coffee in the morning`?",
    choiceLanguage: "ja",
    choices: [
      { id: "a", text: "朝、コーヒーを飲みません。", isCorrect: true },
      { id: "b", text: "朝にコーヒーが飲みます。", isCorrect: false },
      { id: "c", text: "朝、コーヒーは飲みますない。", isCorrect: false },
      { id: "d", text: "朝でコーヒーを飲みでした。", isCorrect: false },
    ],
  },
  {
    id: "q6",
    difficulty: 40,
    grammarFocus: "adjective conjugation",
    grammarPointIds: ["i_adjectives"],
    prompt: "What does `その映画はあまりおもしろくなかったです。` mean?",
    choiceLanguage: "en",
    choices: [
      { id: "a", text: "That movie was not very interesting.", isCorrect: true },
      { id: "b", text: "That movie is always interesting.", isCorrect: false },
      { id: "c", text: "I did not watch that movie.", isCorrect: false },
      { id: "d", text: "That movie became interesting later.", isCorrect: false },
    ],
  },
  {
    id: "q7",
    difficulty: 45,
    grammarFocus: "te-form sequencing",
    grammarPointIds: ["te_form"],
    prompt: "What does `ご飯を食べてから、散歩します。` mean?",
    choiceLanguage: "en",
    choices: [
      { id: "a", text: "After I eat, I will take a walk.", isCorrect: true },
      { id: "b", text: "I eat while walking.", isCorrect: false },
      { id: "c", text: "Before eating, I walk.", isCorrect: false },
      { id: "d", text: "I only eat when I walk.", isCorrect: false },
    ],
  },
  {
    id: "q8",
    difficulty: 50,
    grammarFocus: "te-iru ongoing state",
    grammarPointIds: ["te_iru", "particle_de"],
    prompt: "What does `今、友だちを駅で待っています。` mean?",
    choiceLanguage: "en",
    choices: [
      { id: "a", text: "I am waiting for my friend at the station now.", isCorrect: true },
      { id: "b", text: "My friend waited for me at the station.", isCorrect: false },
      { id: "c", text: "I will meet my friend after arriving at the station.", isCorrect: false },
      { id: "d", text: "I used to wait for my friend at the station.", isCorrect: false },
    ],
  },
  {
    id: "q9",
    difficulty: 55,
    grammarFocus: "tara conditional",
    grammarPointIds: ["conditional_tara"],
    prompt: "What does `時間があったら、その店に行きたいです。` mean?",
    choiceLanguage: "en",
    choices: [
      { id: "a", text: "If I have time, I want to go to that shop.", isCorrect: true },
      { id: "b", text: "When I had time, I worked at that shop.", isCorrect: false },
      { id: "c", text: "That store is always crowded.", isCorrect: false },
      { id: "d", text: "I want the store to give me more time.", isCorrect: false },
    ],
  },
  {
    id: "q10",
    difficulty: 60,
    grammarFocus: "potential form",
    grammarPointIds: ["potential_form"],
    prompt: "What does `この漢字が読めますか。` mean?",
    choiceLanguage: "en",
    choices: [
      { id: "a", text: "Can you read this kanji?", isCorrect: true },
      { id: "b", text: "Did you write this kanji?", isCorrect: false },
      { id: "c", text: "Do you know this dictionary?", isCorrect: false },
      { id: "d", text: "Can I borrow this kanji book?", isCorrect: false },
    ],
  },
  {
    id: "q11",
    difficulty: 65,
    grammarFocus: "passive form",
    grammarPointIds: ["passive_form"],
    prompt: "What does `先生にその質問を聞かれました。` mean?",
    choiceLanguage: "en",
    choices: [
      { id: "a", text: "I was asked that question by the teacher.", isCorrect: true },
      { id: "b", text: "I asked the teacher that question.", isCorrect: false },
      { id: "c", text: "The teacher listened to my question.", isCorrect: false },
      { id: "d", text: "I heard the teacher's question clearly.", isCorrect: false },
    ],
  },
  {
    id: "q12",
    difficulty: 70,
    grammarFocus: "causative form",
    grammarPointIds: ["causative_form"],
    prompt: "What does `母は私に野菜を食べさせようとします。` mean?",
    choiceLanguage: "en",
    choices: [
      { id: "a", text: "My mother tries to make me eat vegetables.", isCorrect: true },
      { id: "b", text: "I try to cook vegetables for my mother.", isCorrect: false },
      { id: "c", text: "My mother and I eat vegetables together.", isCorrect: false },
      { id: "d", text: "I asked my mother to buy vegetables.", isCorrect: false },
    ],
  },
  {
    id: "q13",
    difficulty: 75,
    grammarFocus: "noni contrast",
    grammarPointIds: ["noni"],
    prompt: "What does `雨なのに、彼は傘を持たずに出かけた。` mean?",
    choiceLanguage: "en",
    choices: [
      { id: "a", text: "Even though it was raining, he went out without taking an umbrella.", isCorrect: true },
      { id: "b", text: "Because it was raining, he bought an umbrella.", isCorrect: false },
      { id: "c", text: "He went out to look for his umbrella in the rain.", isCorrect: false },
      { id: "d", text: "He did not know whether it would rain.", isCorrect: false },
    ],
  },
  {
    id: "q14",
    difficulty: 80,
    grammarFocus: "ために purpose",
    grammarPointIds: ["tame_ni"],
    prompt: "What does `健康のために、毎日三十分歩いています。` mean?",
    choiceLanguage: "en",
    choices: [
      { id: "a", text: "For my health, I walk for thirty minutes every day.", isCorrect: true },
      { id: "b", text: "I became healthy after a thirty-minute walk.", isCorrect: false },
      { id: "c", text: "I walk because thirty minutes is healthy.", isCorrect: false },
      { id: "d", text: "Every day I think about going on a walk.", isCorrect: false },
    ],
  },
  {
    id: "q15",
    difficulty: 85,
    grammarFocus: "advanced written expression",
    grammarPointIds: ["literary_forms"],
    prompt: "What does `結果いかんによらず、最後まで責任を持って対応します。` mean?",
    choiceLanguage: "en",
    choices: [
      { id: "a", text: "Regardless of the outcome, I will handle it responsibly to the end.", isCorrect: true },
      { id: "b", text: "The results were good, so I responded immediately.", isCorrect: false },
      { id: "c", text: "I am not responsible for the final result.", isCorrect: false },
      { id: "d", text: "I will report the result at the very end.", isCorrect: false },
    ],
  },
];

function clampLevel(level: number): number {
  return Math.max(10, Math.min(90, Math.round(level)));
}

export function placementRank(level: number) {
  if (level >= 85) return "N1";
  if (level >= 70) return "N2";
  if (level >= 55) return "N3";
  if (level >= 40) return "N4";
  return "N5";
}

export function getPlacementLabel(level: number): string {
  return level <= 25 ? defaultPlacement.label : `JLPT ${placementRank(level)} practice`;
}

export function getPlacementResult(level: number): PlacementResult {
  const normalized = clampLevel(level);
  return {
    level: normalized,
    label: getPlacementLabel(normalized),
  };
}

export function readPlacementResult(raw: string | null | undefined): PlacementResult {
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

export function readPlacementAnswers(
  raw: string | null | undefined
): PlacementAnswerRecord[] {
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed.filter(
      (item): item is PlacementAnswerRecord =>
        item &&
        typeof item.questionId === "string" &&
        typeof item.difficulty === "number" &&
        typeof item.isCorrect === "boolean"
    );
  } catch {
    return [];
  }
}

export function serializePlacementAnswers(
  answers: PlacementAnswerRecord[]
): string {
  return JSON.stringify(answers);
}

export function updatePlacementEstimate(
  currentEstimate: number,
  questionDifficulty: number,
  isCorrect: boolean
): number {
  const expected = 1 / (1 + Math.exp((questionDifficulty - currentEstimate) / 10));
  const actual = isCorrect ? 1 : 0;
  const updated = currentEstimate + 12 * (actual - expected);
  return clampLevel(updated);
}

export function getNextPlacementQuestion(
  estimate: number,
  usedQuestionIds: string[],
  lastAnswerCorrect?: boolean,
  previousQuestionId?: string
): PlacementQuestion | null {
  const unused = placementQuestionBank.filter(
    (question) => !usedQuestionIds.includes(question.id)
  );

  if (unused.length === 0) return null;

  const target =
    estimate + (lastAnswerCorrect === undefined ? 0 : lastAnswerCorrect ? 8 : -8);

  const previousQuestion = previousQuestionId
    ? placementQuestionBank.find((question) => question.id === previousQuestionId)
    : null;

  return unused.sort((a, b) => {
    const diffA = Math.abs(a.difficulty - target);
    const diffB = Math.abs(b.difficulty - target);
    const repetitionPenaltyA =
      previousQuestion &&
      a.grammarPointIds.some((id) => previousQuestion.grammarPointIds.includes(id))
        ? 6
        : 0;
    const repetitionPenaltyB =
      previousQuestion &&
      b.grammarPointIds.some((id) => previousQuestion.grammarPointIds.includes(id))
        ? 6
        : 0;
    return diffA + repetitionPenaltyA - (diffB + repetitionPenaltyB);
  })[0];
}

export function finalizePlacementResult(
  answers: PlacementAnswerRecord[],
  currentEstimate: number
): PlacementResult {
  if (answers.length === 0) {
    return defaultPlacement;
  }

  const averageCorrectDifficulty =
    answers.filter((answer) => answer.isCorrect).reduce((sum, answer) => sum + answer.difficulty, 0) /
    Math.max(1, answers.filter((answer) => answer.isCorrect).length);

  const averageWrongDifficulty =
    answers.filter((answer) => !answer.isCorrect).reduce((sum, answer) => sum + answer.difficulty, 0) /
    Math.max(1, answers.filter((answer) => !answer.isCorrect).length);

  let finalEstimate = currentEstimate;

  if (Number.isFinite(averageCorrectDifficulty) && answers.some((answer) => answer.isCorrect)) {
    finalEstimate = (finalEstimate + averageCorrectDifficulty) / 2;
  }

  if (Number.isFinite(averageWrongDifficulty) && answers.some((answer) => !answer.isCorrect)) {
    finalEstimate = (finalEstimate + (averageWrongDifficulty - 8)) / 2;
  }

  return getPlacementResult(finalEstimate);
}

export function shufflePlacementQuestion(
  question: PlacementQuestion | null
): PlacementQuestion | null {
  if (!question) return null;

  const choices = [...question.choices];

  for (let index = choices.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    const current = choices[index];
    choices[index] = choices[swapIndex];
    choices[swapIndex] = current;
  }

  return {
    ...question,
    choices,
  };
}

export function derivePlacementSeeds(
  answers: PlacementAnswerRecord[]
): PlacementSeed[] {
  const seedMap = new Map<
    string,
    { totalAccuracy: number; attempts: number; totalMastery: number }
  >();

  for (const answer of answers) {
    const question = placementQuestionBank.find(
      (entry) => entry.id === answer.questionId
    );

    if (!question) continue;

    const observationMastery = answer.isCorrect
      ? Math.min(82, Math.round(20 + question.difficulty * 0.75))
      : Math.max(8, Math.round(question.difficulty * 0.25));

    for (const grammarPointId of question.grammarPointIds) {
      const existing = seedMap.get(grammarPointId) ?? {
        totalAccuracy: 0,
        attempts: 0,
        totalMastery: 0,
      };

      existing.totalAccuracy += answer.isCorrect ? 1 : 0;
      existing.attempts += 1;
      existing.totalMastery += observationMastery;
      seedMap.set(grammarPointId, existing);
    }
  }

  return Array.from(seedMap.entries()).map(([grammarPointId, stats]) => ({
    grammarPointId,
    accuracy: stats.totalAccuracy / stats.attempts,
    attempts: stats.attempts,
    masteryLevel: Math.round(stats.totalMastery / stats.attempts),
  }));
}
