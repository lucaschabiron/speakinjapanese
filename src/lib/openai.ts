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

  const response = await openai.chat.completions.create({
    model,
    messages: [
      {
        role: "system",
        content:
          "You are a Japanese language learning expert. Always return strict JSON only that matches the requested schema.",
      },
      {
        role: "user",
        content: prompt,
      },
    ],
    temperature: 0.9,
    presence_penalty: 0.7,
    frequency_penalty: 0.2,
    max_tokens: 500,
    response_format: { type: "json_object" },
  });

  const content = response.choices[0]?.message?.content;
  if (!content) {
    throw new Error("Failed to generate sentence");
  }

  try {
    const parsed = JSON.parse(content);
    return {
      text: parsed.sentence,
      language: parsed.language,
      grammarPointsUsed:
        parsed.grammarPointsUsed || request.targetGrammarPoints,
      difficulty: parsed.difficulty || 5,
      expectedTranslations: parsed.expectedTranslations || [],
      topic: parsed.topic,
      hints: parsed.hints,
    };
  } catch {
    console.error("Failed to parse AI response:", content);
    // Retry with stricter prompt
    const retryResponse = await openai.chat.completions.create({
      model,
      messages: [
        { role: "system", content: "Return strict JSON only." },
        {
          role: "user",
          content: `Generate exactly one ${sourceLanguage} sentence with varied topic and use at least one of: ${grammarDescriptions}. Output JSON with keys sentence, language, grammarPointsUsed, difficulty, expectedTranslations.`,
        },
      ],
      temperature: 0.8,
      presence_penalty: 0.6,
      max_tokens: 300,
    });

    const retryContent = retryResponse.choices[0]?.message?.content;
    if (retryContent) {
      try {
        const retryParsed = JSON.parse(retryContent);
        return {
          text: retryParsed.sentence,
          language: retryParsed.language,
          grammarPointsUsed:
            retryParsed.grammarPointsUsed || request.targetGrammarPoints,
          difficulty: retryParsed.difficulty || 5,
          expectedTranslations: retryParsed.expectedTranslations || [],
        };
      } catch {
        console.error("Retry also failed to parse:", retryContent);
      }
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

  const response = await openai.chat.completions.create({
    model: model2,
    messages: [
      {
        role: "system",
        content:
          "You are a Japanese language teacher providing constructive feedback on translations. Be thorough but encouraging. Output strict JSON only.",
      },
      {
        role: "user",
        content: prompt,
      },
    ],
    temperature: 0.2,
    max_tokens: 600,
    response_format: { type: "json_object" },
  });

  const content = response.choices[0]?.message?.content;
  if (!content) {
    throw new Error("Failed to get correction feedback");
  }

  try {
    const parsed = JSON.parse(content);
    return {
      accuracyScore: parsed.accuracyScore || 0.5,
      feedback: parsed.feedback || "Translation evaluated",
      correctedVersion: parsed.correctedVersion,
      grammarFeedback: parsed.grammarFeedback || [],
      suggestions: parsed.suggestions || [],
    };
  } catch {
    console.error("Failed to parse correction response:", content);

    // Retry with stricter prompt
    const retryResponse = await openai.chat.completions.create({
      model: model2,
      messages: [
        {
          role: "system",
          content:
            "You are a Japanese language teacher. You MUST respond with valid JSON only, no additional text or formatting.",
        },
        {
          role: "user",
          content: `Evaluate this translation. RESPOND WITH VALID JSON ONLY:

{
  "accuracyScore": 0.8,
  "feedback": "brief feedback on the translation",
  "correctedVersion": null,
  "grammarFeedback": ["grammar point feedback"],
  "suggestions": ["improvement suggestions"]
}

Original: "${request.originalText}"
Translation: "${request.userTranslation}"`,
        },
      ],
      temperature: 0.3,
      max_tokens: 400,
    });

    const retryContent = retryResponse.choices[0]?.message?.content;
    if (!retryContent) {
      throw new Error("Failed to get correction after retry");
    }

    try {
      const retryParsed = JSON.parse(retryContent);
      return {
        accuracyScore: retryParsed.accuracyScore || 0.5,
        feedback: retryParsed.feedback || "Translation evaluated",
        correctedVersion: retryParsed.correctedVersion,
        grammarFeedback: retryParsed.grammarFeedback || [],
        suggestions: retryParsed.suggestions || [],
      };
    } catch {
      console.error("Correction retry also failed:", retryContent);
      // Fallback response
      return {
        accuracyScore: 0.5,
        feedback: "Your translation has been noted. Keep practicing!",
        correctedVersion: undefined,
        grammarFeedback: [],
        suggestions: ["Continue practicing Japanese translations"],
      };
    }
  }
}
