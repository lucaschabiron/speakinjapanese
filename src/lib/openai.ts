import OpenAI from "openai";
import { GrammarPoint } from "@/data/grammarPoints";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export interface SentenceGenerationRequest {
  targetGrammarPoints: string[];
  userLevel: number; // 0-100
  translationDirection: "jp-to-en" | "en-to-jp";
  difficulty?: "easy" | "medium" | "hard";
}

export interface GeneratedSentence {
  text: string;
  language: "ja" | "en";
  grammarPointsUsed: string[];
  difficulty: number; // 1-10 scale
  expectedTranslations: string[];
  topic?: string;
  hints?: string[];
}

type ResponseContentItem = { type?: string; json?: unknown };
type ResponsesObject = {
  output?: Array<{ content?: Array<ResponseContentItem> }>;
  output_text?: string;
};

function extractJSONFromResponse(
  resp: ResponsesObject | unknown
): unknown | null {
  try {
    const r = resp as ResponsesObject;
    const first = r?.output?.[0]?.content?.[0] as
      | ResponseContentItem
      | undefined;
    if (
      first &&
      first.type === "json" &&
      Object.prototype.hasOwnProperty.call(first, "json")
    ) {
      return first.json as unknown;
    }
    const text = r?.output_text;
    if (typeof text === "string") return JSON.parse(text);
  } catch {
    // ignore
  }
  return null;
}

function isGeneratedPayload(value: unknown): value is {
  sentence: string;
  language: "ja" | "en";
  grammarPointsUsed?: string[];
  difficulty?: number;
  expectedTranslations?: string[];
  topic?: string;
  hints?: string[];
} {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.sentence === "string" &&
    (v.language === "ja" || v.language === "en")
  );
}

function isCorrectionPayload(value: unknown): value is {
  accuracyScore?: number;
  feedback?: string;
  correctedVersion?: string | null;
  grammarFeedback?: string[];
  suggestions?: string[];
} {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return typeof v.feedback === "string" || typeof v.accuracyScore === "number";
}

export async function generateSentence(
  request: SentenceGenerationRequest,
  grammarPoints: GrammarPoint[]
): Promise<GeneratedSentence> {
  const targetGrammar = grammarPoints.filter((gp) =>
    request.targetGrammarPoints.includes(gp.id)
  );

  const grammarDescriptions = targetGrammar
    .map((gp) => `${gp.name}: ${gp.description} (${gp.jlptLevel})`)
    .join(", ");

  const sourceLanguage =
    request.translationDirection === "jp-to-en" ? "Japanese" : "English";
  const targetLanguage =
    request.translationDirection === "jp-to-en" ? "English" : "Japanese";

  const prompt = `Generate exactly one ${sourceLanguage} sentence for Japanese language learning.

Constraints:
- User level: ${request.userLevel}/100 (adapt difficulty accordingly)
- Target grammar points (use at least one; prefer all if natural): ${grammarDescriptions}
- Vary topics to avoid repetition; randomly choose among: daily life, travel, food, school, work, hobbies, weather, shopping, health, technology.
- Avoid trivial boilerplate (e.g., "私は学生です"). Keep it natural and idiomatic.
- Provide ${targetLanguage} translations: 2–4 natural alternatives.
- Difficulty: integer 1–10 reflecting complexity.
- Output must be strictly valid JSON matching this schema (no extra text):
{
  "sentence": string,
  "language": "${request.translationDirection === "jp-to-en" ? "ja" : "en"}",
  "grammarPointsUsed": string[],
  "difficulty": number,
  "expectedTranslations": string[],
  "topic": string,
  "hints": string[]
}`;

  const model = "gpt-5-nano-2025-08-07";

  const response = await openai.responses.create({
    model,
    input: [
      {
        role: "system",
        content:
          "You are a Japanese language learning expert. Always return strict JSON only that matches the requested schema.",
      },
      { role: "user", content: prompt },
    ],
    temperature: 0.9,
    max_output_tokens: 500,
    reasoning: { effort: "low" },
  });

  const parsed = extractJSONFromResponse(response);
  if (isGeneratedPayload(parsed)) {
    return {
      text: parsed.sentence,
      language: parsed.language,
      grammarPointsUsed:
        parsed.grammarPointsUsed || request.targetGrammarPoints,
      difficulty: typeof parsed.difficulty === "number" ? parsed.difficulty : 5,
      expectedTranslations: Array.isArray(parsed.expectedTranslations)
        ? parsed.expectedTranslations
        : [],
      topic: typeof parsed.topic === "string" ? parsed.topic : undefined,
      hints: Array.isArray(parsed.hints) ? parsed.hints : undefined,
    };
  }

  // Fallback with varied samples to avoid repetition
  const samples = [
    {
      ja: "朝の電車はとても混んでいて、次の駅でやっと座れた。",
      en: "The morning train was packed, and I finally found a seat at the next station.",
    },
    {
      ja: "雨が降りそうだから、傘を持っていったほうがいいよ。",
      en: "It looks like it might rain, so you should bring an umbrella.",
    },
    {
      ja: "友だちと約束したから、今日は早めに仕事を切り上げるつもりだ。",
      en: "I promised a friend, so I plan to wrap up work early today.",
    },
    {
      ja: "新しいレシピを試したら、思ったより簡単でおいしかった。",
      en: "When I tried a new recipe, it was easier and tastier than I expected.",
    },
  ];
  const pick = samples[Math.floor(Math.random() * samples.length)];
  const isJa = request.translationDirection === "jp-to-en";
  return {
    text: isJa ? pick.ja : pick.en,
    language: isJa ? "ja" : "en",
    grammarPointsUsed: request.targetGrammarPoints,
    difficulty: 4,
    expectedTranslations: isJa ? [pick.en] : [pick.ja],
  };
}

export interface TranslationCorrectionRequest {
  originalText: string;
  originalLanguage: "ja" | "en";
  userTranslation: string;
  targetLanguage: "ja" | "en";
  grammarPointsUsed: string[];
}

export interface TranslationCorrection {
  accuracyScore: number; // 0-1
  feedback: string;
  correctedVersion?: string;
  grammarFeedback: string[];
  suggestions: string[];
}

export async function correctTranslation(
  request: TranslationCorrectionRequest,
  grammarPoints: GrammarPoint[]
): Promise<TranslationCorrection> {
  const relevantGrammar = grammarPoints.filter((gp) =>
    request.grammarPointsUsed.includes(gp.id)
  );

  const grammarContext = relevantGrammar
    .map((gp) => `${gp.name}: ${gp.description}`)
    .join(", ");

  const isJapaneseToEnglish = request.originalLanguage === "ja";
  const focusArea = isJapaneseToEnglish
    ? "Focus primarily on whether the user understood the Japanese grammar and meaning. Minor English style issues (like capitalization) should not significantly impact the score unless they affect meaning."
    : "Focus on Japanese grammar accuracy, particle usage, verb forms, and natural Japanese expression. This is about learning Japanese, not English.";

  const prompt = `Evaluate this Japanese translation practice attempt:

Original (${request.originalLanguage}): "${request.originalText}"
User translation (${request.targetLanguage}): "${request.userTranslation}"
Grammar points involved: ${grammarContext}

${focusArea}

Provide detailed feedback in JSON format:
{
  "accuracyScore": score_from_0_to_1,
  "feedback": "detailed explanation focusing on Japanese language learning",
  "correctedVersion": "improved version if needed (null if translation is good)",
  "grammarFeedback": ["specific Japanese grammar point feedback"],
  "suggestions": ["suggestions for improving Japanese language skills"]
}

Be encouraging and focus on Japanese language learning. Don't penalize heavily for minor English style issues when translating from Japanese.`;

  const model2 = "gpt-5-nano-2025-08-07";

  const response = await openai.responses.create({
    model: model2,
    input: [
      {
        role: "system",
        content:
          "You are a Japanese language teacher providing constructive feedback on translations. Be thorough but encouraging. Output strict JSON only.",
      },
      { role: "user", content: prompt },
    ],
    temperature: 0.2,
    max_output_tokens: 600,
    reasoning: { effort: "low" },
  });

  const parsed = extractJSONFromResponse(response);
  if (!isCorrectionPayload(parsed)) {
    return {
      accuracyScore: 0.5,
      feedback: "Your translation has been noted. Keep practicing!",
      correctedVersion: undefined,
      grammarFeedback: [],
      suggestions: ["Continue practicing Japanese translations"],
    };
  }

  return {
    accuracyScore:
      typeof parsed.accuracyScore === "number" ? parsed.accuracyScore : 0.5,
    feedback:
      typeof parsed.feedback === "string"
        ? parsed.feedback
        : "Translation evaluated",
    correctedVersion:
      typeof parsed.correctedVersion === "string"
        ? parsed.correctedVersion
        : undefined,
    grammarFeedback: Array.isArray(parsed.grammarFeedback)
      ? parsed.grammarFeedback
      : [],
    suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions : [],
  };
}
