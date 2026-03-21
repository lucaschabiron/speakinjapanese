import OpenAI from "openai";
import { GrammarPoint } from "@/data/grammarPoints";
import { practiceCorpus } from "@/data/practiceCorpus";

let openai: OpenAI | null = null;

function getOpenAIClient(): OpenAI | null {
  if (!process.env.OPENAI_API_KEY) {
    return null;
  }

  if (!openai) {
    openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }

  return openai;
}

function getPreferredModels(): string[] {
  const configured = process.env.OPENAI_MODEL?.trim();
  return configured
    ? [configured, "gpt-4o-mini", "gpt-4.1-mini"]
    : ["gpt-4o-mini", "gpt-4.1-mini"];
}

export interface SentenceGenerationRequest {
  targetGrammarPoints: string[];
  userLevel: number;
  translationDirection: "jp-to-en" | "en-to-jp";
  difficulty?: "easy" | "medium" | "hard";
}

export interface GeneratedSentence {
  text: string;
  language: "ja" | "en";
  grammarPointsUsed: string[];
  difficulty: number;
  expectedTranslations: string[];
  topic?: string;
  hints?: string[];
}

export interface TranslationCorrectionRequest {
  originalText: string;
  originalLanguage: "ja" | "en";
  userTranslation: string;
  targetLanguage: "ja" | "en";
  grammarPointsUsed: string[];
  expectedTranslations?: string[];
}

export interface TranslationCorrection {
  accuracyScore: number;
  meaningScore: number;
  grammarScore: number;
  naturalnessScore: number;
  feedback: string;
  correctedVersion?: string;
  strengths: string[];
  grammarFeedback: string[];
  suggestions: string[];
}

type GeneratedPayload = {
  sentence: string;
  language: "ja" | "en";
  grammarPointsUsed: string[];
  difficulty: number;
  expectedTranslations: string[];
  topic?: string;
  hints?: string[];
};

type CorrectionPayload = {
  accuracyScore: number;
  meaningScore: number;
  grammarScore: number;
  naturalnessScore: number;
  feedback: string;
  correctedVersion?: string | null;
  strengths: string[];
  grammarFeedback: string[];
  suggestions: string[];
};

const sentenceSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    sentence: { type: "string" },
    language: { type: "string", enum: ["ja", "en"] },
    grammarPointsUsed: { type: "array", items: { type: "string" } },
    difficulty: { type: "number" },
    expectedTranslations: { type: "array", items: { type: "string" } },
    topic: { type: "string" },
    hints: { type: "array", items: { type: "string" } },
  },
  required: [
    "sentence",
    "language",
    "grammarPointsUsed",
    "difficulty",
    "expectedTranslations",
    "topic",
    "hints",
  ],
} as const;

const correctionSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    accuracyScore: { type: "number" },
    meaningScore: { type: "number" },
    grammarScore: { type: "number" },
    naturalnessScore: { type: "number" },
    feedback: { type: "string" },
    correctedVersion: { type: ["string", "null"] },
    strengths: { type: "array", items: { type: "string" } },
    grammarFeedback: { type: "array", items: { type: "string" } },
    suggestions: { type: "array", items: { type: "string" } },
  },
  required: [
    "accuracyScore",
    "meaningScore",
    "grammarScore",
    "naturalnessScore",
    "feedback",
    "correctedVersion",
    "strengths",
    "grammarFeedback",
    "suggestions",
  ],
} as const;

function normalizeEnglish(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeJapanese(text: string): string {
  return text.replace(/[\s。、「」！？!?,.]/g, "").trim();
}

function normalizeJapaneseLoose(text: string): string {
  return normalizeJapanese(text).replace(/[はがをにでへともからまでの]/g, "");
}

function tokenizeEnglish(text: string): string[] {
  return normalizeEnglish(text).split(" ").filter(Boolean);
}

function bigrams(text: string): Set<string> {
  const normalized = normalizeJapanese(text);
  const grams = new Set<string>();
  for (let i = 0; i < normalized.length - 1; i += 1) {
    grams.add(normalized.slice(i, i + 2));
  }
  return grams;
}

function unigrams(text: string): Set<string> {
  return new Set(Array.from(text).filter(Boolean));
}

function overlapRatio(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let overlap = 0;
  for (const value of a) {
    if (b.has(value)) overlap += 1;
  }
  return overlap / Math.max(a.size, b.size);
}

function englishSimilarity(a: string, b: string): number {
  const aTokens = new Set(tokenizeEnglish(a));
  const bTokens = new Set(tokenizeEnglish(b));
  return overlapRatio(aTokens, bTokens);
}

function japaneseSimilarity(a: string, b: string): number {
  const strictA = normalizeJapanese(a);
  const strictB = normalizeJapanese(b);

  if (strictA === strictB) {
    return 1;
  }

  const looseA = normalizeJapaneseLoose(a);
  const looseB = normalizeJapaneseLoose(b);

  const strictBigram = overlapRatio(bigrams(strictA), bigrams(strictB));
  const looseBigram = overlapRatio(bigrams(looseA), bigrams(looseB));
  const looseUnigram = overlapRatio(unigrams(looseA), unigrams(looseB));

  return clamp(strictBigram * 0.45 + looseBigram * 0.35 + looseUnigram * 0.2);
}

function clamp(value: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, value));
}

function getDifficultyTarget(
  userLevel: number,
  difficulty?: "easy" | "medium" | "hard"
): number {
  if (difficulty === "easy") return 2;
  if (difficulty === "hard") return 7;
  if (userLevel >= 75) return 7;
  if (userLevel >= 50) return 5;
  return 3;
}

function getCorpusCandidate(request: SentenceGenerationRequest): GeneratedSentence {
  const matches = practiceCorpus
    .map((entry) => {
      const grammarMatchCount = entry.grammarPointsUsed.filter((point) =>
        request.targetGrammarPoints.includes(point)
      ).length;
      const desiredLanguage = request.translationDirection === "jp-to-en" ? "ja" : "en";
      const languageMatch = desiredLanguage === "ja" ? 1 : 1;
      const difficultyDistance = Math.abs(
        entry.difficulty - getDifficultyTarget(request.userLevel, request.difficulty)
      );

      return {
        entry,
        score: grammarMatchCount * 10 + languageMatch * 2 - difficultyDistance,
      };
    })
    .sort((a, b) => b.score - a.score);

  const pool = matches.slice(0, Math.min(5, matches.length));
  const pick = pool[Math.floor(Math.random() * pool.length)]?.entry ?? practiceCorpus[0];
  const isJapanesePrompt = request.translationDirection === "jp-to-en";

  return {
    text: isJapanesePrompt ? pick.japanese : pick.english[0],
    language: isJapanesePrompt ? "ja" : "en",
    grammarPointsUsed: pick.grammarPointsUsed,
    difficulty: pick.difficulty,
    expectedTranslations: isJapanesePrompt ? pick.english : [pick.japanese],
    topic: pick.topic,
    hints: pick.hints,
  };
}

function grammarNotes(grammarPointIds: string[], grammarPoints: GrammarPoint[]): string[] {
  return grammarPointIds
    .map((id) => grammarPoints.find((point) => point.id === id))
    .filter((point): point is GrammarPoint => Boolean(point))
    .slice(0, 3)
    .map((point) => `Check ${point.name.toLowerCase()}.`);
}

function localCorrection(
  request: TranslationCorrectionRequest,
  grammarPoints: GrammarPoint[]
): TranslationCorrection {
  const expected = request.expectedTranslations?.filter(Boolean) ?? [];
  const similarityScores = expected.map((candidate) =>
    request.targetLanguage === "en"
      ? englishSimilarity(request.userTranslation, candidate)
      : japaneseSimilarity(request.userTranslation, candidate)
  );
  const bestIndex = similarityScores.indexOf(Math.max(...similarityScores, 0));
  const bestExpected = expected[bestIndex] ?? expected[0];
  const rawScore = similarityScores[bestIndex] ?? 0;
  const meaningScore = clamp(rawScore * 1.1 + 0.08);
  const grammarScore = clamp(
    rawScore * 1.02 + (request.grammarPointsUsed.length > 0 ? 0.05 : 0.03)
  );
  const naturalnessScore = clamp(rawScore * 0.92 + 0.06);
  const accuracyScore = clamp(
    meaningScore * 0.5 + grammarScore * 0.3 + naturalnessScore * 0.2
  );
  const notes = grammarNotes(request.grammarPointsUsed, grammarPoints);
  const strengths: string[] = [];

  let feedback = "Solid attempt.";
  if (accuracyScore >= 0.9) {
    feedback = "Strong answer. The meaning is clear and natural.";
    strengths.push("You preserved the core meaning very accurately.");
    strengths.push("Your phrasing sounds natural in the target language.");
  } else if (accuracyScore >= 0.75) {
    feedback = "Good answer. The main meaning is there with only small issues.";
    strengths.push("You kept the main message of the sentence.");
  } else if (accuracyScore >= 0.5) {
    feedback = "Partly correct. Some key wording or grammar is still off.";
    strengths.push("You caught part of the sentence structure correctly.");
  } else {
    feedback = "The main meaning did not come through yet. Compare and try again.";
  }

  if (meaningScore >= 0.65) {
    strengths.push("Important context clues mostly came through.");
  }

  if (notes.length > 0 && grammarScore >= 0.65) {
    strengths.push(`You showed some control of ${notes[0].split(":")[0]}.`);
  }

  const suggestions: string[] = [];
  if (request.targetLanguage === "en") {
    suggestions.push("Keep particles visible in the English meaning.");
    suggestions.push("Keep tense and time words like yesterday or now.");
  } else {
    suggestions.push("Double-check particles like は, が, を, に, and で.");
    suggestions.push("Match the verb ending to tense and politeness.");
  }

  if (notes.length > 0) {
    suggestions.push(notes[0]);
  }

  return {
    accuracyScore,
    meaningScore,
    grammarScore,
    naturalnessScore,
    feedback,
    correctedVersion:
      bestExpected && accuracyScore < 0.95 ? bestExpected : undefined,
    strengths: strengths.slice(0, 3),
    grammarFeedback: notes,
    suggestions: suggestions.slice(0, 3),
  };
}

async function createStructuredResponse<T>(params: {
  instructions: string;
  input: string;
  schemaName: string;
  schema: Record<string, unknown>;
  maxOutputTokens: number;
}): Promise<T> {
  const client = getOpenAIClient();
  if (!client) {
    throw new Error("OpenAI client unavailable");
  }

  let lastError: unknown = null;

  for (const model of getPreferredModels()) {
    try {
      const response = await client.responses.create({
        model,
        instructions: params.instructions,
        input: params.input,
        max_output_tokens: params.maxOutputTokens,
        text: {
          format: {
            type: "json_schema",
            name: params.schemaName,
            strict: true,
            schema: params.schema,
          },
        },
      });

      const text = response.output_text?.trim();
      if (!text) {
        throw new Error(`Empty response from model ${model}`);
      }

      return JSON.parse(text) as T;
    } catch (error) {
      lastError = error;
      console.error(`OpenAI request failed for model ${model}:`, error);
    }
  }

  throw lastError instanceof Error ? lastError : new Error("OpenAI request failed");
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
- User level: ${request.userLevel}/100
- Use at least one of these grammar points naturally: ${grammarDescriptions}
- Keep the sentence practical and natural.
- Give 2 to 4 acceptable ${targetLanguage} translations.
- Include short learner-friendly hints.
- Return only data that matches the schema.`;

  try {
    const parsed = await createStructuredResponse<GeneratedPayload>({
      instructions:
        "You create short, natural Japanese-learning prompts and follow the schema exactly.",
      input: prompt,
      schemaName: "generated_sentence",
      schema: sentenceSchema,
      maxOutputTokens: 500,
    });

    if (
      parsed &&
      typeof parsed.sentence === "string" &&
      (parsed.language === "ja" || parsed.language === "en") &&
      Array.isArray(parsed.expectedTranslations)
    ) {
      return {
        text: parsed.sentence,
        language: parsed.language,
        grammarPointsUsed:
          parsed.grammarPointsUsed?.length > 0
            ? parsed.grammarPointsUsed
            : request.targetGrammarPoints,
        difficulty: Number.isFinite(parsed.difficulty) ? parsed.difficulty : 5,
        expectedTranslations: parsed.expectedTranslations,
        topic: parsed.topic,
        hints: parsed.hints,
      };
    }
  } catch (error) {
    console.error("Falling back to local sentence generation:", error);
  }

  return getCorpusCandidate(request);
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

  const prompt = `Evaluate this Japanese translation practice attempt.

Original (${request.originalLanguage}): ${request.originalText}
User translation (${request.targetLanguage}): ${request.userTranslation}
Reference translations: ${(request.expectedTranslations ?? []).join(" | ")}
Grammar points involved: ${grammarContext}

Score from 0 to 1 for overall accuracy, meaning, grammar, and naturalness.
Return 1 to 3 strengths describing what the learner got right before focusing on mistakes.
Keep grammarFeedback and suggestions short, concrete, and actionable.
For EN->JP, accept valid variation generously: kana-only answers, small word-order differences, and alternate but natural phrasing should not be over-penalized.
Keep feedback concise: 1 or 2 short sentences max.
Focus on meaning first, then grammar accuracy and naturalness. Return only schema data.`;

  try {
    const parsed = await createStructuredResponse<CorrectionPayload>({
      instructions:
        "You are a Japanese teacher. Give specific, constructive feedback and follow the schema exactly.",
      input: prompt,
      schemaName: "translation_correction",
      schema: correctionSchema,
      maxOutputTokens: 600,
    });

    if (
      parsed &&
      typeof parsed.accuracyScore === "number" &&
      typeof parsed.meaningScore === "number" &&
      typeof parsed.grammarScore === "number" &&
      typeof parsed.naturalnessScore === "number" &&
      typeof parsed.feedback === "string" &&
      Array.isArray(parsed.strengths) &&
      Array.isArray(parsed.grammarFeedback) &&
      Array.isArray(parsed.suggestions)
    ) {
      return {
        accuracyScore: clamp(parsed.accuracyScore),
        meaningScore: clamp(parsed.meaningScore),
        grammarScore: clamp(parsed.grammarScore),
        naturalnessScore: clamp(parsed.naturalnessScore),
        feedback: parsed.feedback,
        correctedVersion:
          typeof parsed.correctedVersion === "string"
            ? parsed.correctedVersion
            : undefined,
        strengths: parsed.strengths,
        grammarFeedback: parsed.grammarFeedback,
        suggestions: parsed.suggestions,
      };
    }
  } catch (error) {
    console.error("Falling back to local translation correction:", error);
  }

  return localCorrection(request, grammarPoints);
}
