import OpenAI from 'openai';
import { GrammarPoint } from '@/data/grammarPoints';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export interface SentenceGenerationRequest {
  targetGrammarPoints: string[];
  userLevel: number; // 0-100
  translationDirection: 'jp-to-en' | 'en-to-jp';
  difficulty?: 'easy' | 'medium' | 'hard';
}

export interface GeneratedSentence {
  text: string;
  language: 'ja' | 'en';
  grammarPointsUsed: string[];
  difficulty: number; // 1-10 scale
  expectedTranslations: string[];
}

export async function generateSentence(
  request: SentenceGenerationRequest,
  grammarPoints: GrammarPoint[],
  isAuthenticated: boolean = false
): Promise<GeneratedSentence> {
  const targetGrammar = grammarPoints.filter(gp => 
    request.targetGrammarPoints.includes(gp.id)
  );
  
  const grammarDescriptions = targetGrammar.map(gp => 
    `${gp.name}: ${gp.description} (${gp.jlptLevel})`
  ).join(', ');

  const sourceLanguage = request.translationDirection === 'jp-to-en' ? 'Japanese' : 'English';
  const targetLanguage = request.translationDirection === 'jp-to-en' ? 'English' : 'Japanese';
  
  const prompt = `Generate a ${sourceLanguage} sentence for Japanese language learning practice.

Requirements:
- User level: ${request.userLevel}/100
- Target grammar points: ${grammarDescriptions}
- The sentence should incorporate these grammar points naturally
- Difficulty should be appropriate for the user's level
- Provide 2-3 possible ${targetLanguage} translations

Respond in JSON format:
{
  "sentence": "the generated sentence",
  "language": "${request.translationDirection === 'jp-to-en' ? 'ja' : 'en'}",
  "grammarPointsUsed": ["array", "of", "grammar", "point", "ids"],
  "difficulty": difficulty_from_1_to_10,
  "expectedTranslations": ["translation1", "translation2", "translation3"]
}`;

  const model = isAuthenticated ? 'gpt-4.1-mini' : 'gpt-4.1-nano';
  
  const response = await openai.chat.completions.create({
    model,
    messages: [
      {
        role: 'system',
        content: 'You are a Japanese language learning expert. Generate appropriate practice sentences with accurate grammar and natural translations.'
      },
      {
        role: 'user',
        content: prompt
      }
    ],
    temperature: 0.7,
    max_tokens: 500,
  });

  const content = response.choices[0]?.message?.content;
  if (!content) {
    throw new Error('Failed to generate sentence');
  }

  try {
    const parsed = JSON.parse(content);
    return {
      text: parsed.sentence,
      language: parsed.language,
      grammarPointsUsed: parsed.grammarPointsUsed || request.targetGrammarPoints,
      difficulty: parsed.difficulty || 5,
      expectedTranslations: parsed.expectedTranslations || []
    };
  } catch (error) {
    console.error('Failed to parse AI response:', content);
    
    // Retry with stricter prompt
    const retryResponse = await openai.chat.completions.create({
      model,
      messages: [
        {
          role: 'system',
          content: 'You are a Japanese language learning expert. You MUST respond with valid JSON only, no additional text or formatting.'
        },
        {
          role: 'user',
          content: `Generate a ${sourceLanguage} sentence for Japanese practice. RESPOND WITH VALID JSON ONLY:

{
  "sentence": "the generated sentence",
  "language": "${request.translationDirection === 'jp-to-en' ? 'ja' : 'en'}",
  "grammarPointsUsed": ["${request.targetGrammarPoints.join('", "')}"],
  "difficulty": 5,
  "expectedTranslations": ["translation1", "translation2"]
}`
        }
      ],
      temperature: 0.3,
      max_tokens: 300,
    });

    const retryContent = retryResponse.choices[0]?.message?.content;
    if (!retryContent) {
      throw new Error('Failed to generate sentence after retry');
    }

    try {
      const retryParsed = JSON.parse(retryContent);
      return {
        text: retryParsed.sentence,
        language: retryParsed.language,
        grammarPointsUsed: retryParsed.grammarPointsUsed || request.targetGrammarPoints,
        difficulty: retryParsed.difficulty || 5,
        expectedTranslations: retryParsed.expectedTranslations || []
      };
    } catch (retryError) {
      console.error('Retry also failed:', retryContent);
      // Fallback response
      return {
        text: request.translationDirection === 'jp-to-en' ? '私は学生です。' : 'I am a student.',
        language: request.translationDirection === 'jp-to-en' ? 'ja' : 'en',
        grammarPointsUsed: request.targetGrammarPoints,
        difficulty: 3,
        expectedTranslations: request.translationDirection === 'jp-to-en' ? ['I am a student.'] : ['私は学生です。']
      };
    }
  }
}

export interface TranslationCorrectionRequest {
  originalText: string;
  originalLanguage: 'ja' | 'en';
  userTranslation: string;
  targetLanguage: 'ja' | 'en';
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
  grammarPoints: GrammarPoint[],
  isAuthenticated: boolean = false
): Promise<TranslationCorrection> {
  const relevantGrammar = grammarPoints.filter(gp => 
    request.grammarPointsUsed.includes(gp.id)
  );
  
  const grammarContext = relevantGrammar.map(gp => 
    `${gp.name}: ${gp.description}`
  ).join(', ');

  const isJapaneseToEnglish = request.originalLanguage === 'ja';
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

  const model = isAuthenticated ? 'gpt-4.1-mini' : 'gpt-4.1-nano';
  
  const response = await openai.chat.completions.create({
    model,
    messages: [
      {
        role: 'system',
        content: 'You are a Japanese language teacher providing constructive feedback on translations. Be thorough but encouraging.'
      },
      {
        role: 'user',
        content: prompt
      }
    ],
    temperature: 0.3,
    max_tokens: 600,
  });

  const content = response.choices[0]?.message?.content;
  if (!content) {
    throw new Error('Failed to get correction feedback');
  }

  try {
    const parsed = JSON.parse(content);
    return {
      accuracyScore: parsed.accuracyScore || 0.5,
      feedback: parsed.feedback || 'Translation evaluated',
      correctedVersion: parsed.correctedVersion,
      grammarFeedback: parsed.grammarFeedback || [],
      suggestions: parsed.suggestions || []
    };
  } catch (error) {
    console.error('Failed to parse correction response:', content);
    
    // Retry with stricter prompt
    const retryResponse = await openai.chat.completions.create({
      model,
      messages: [
        {
          role: 'system',
          content: 'You are a Japanese language teacher. You MUST respond with valid JSON only, no additional text or formatting.'
        },
        {
          role: 'user',
          content: `Evaluate this translation. RESPOND WITH VALID JSON ONLY:

{
  "accuracyScore": 0.8,
  "feedback": "brief feedback on the translation",
  "correctedVersion": null,
  "grammarFeedback": ["grammar point feedback"],
  "suggestions": ["improvement suggestions"]
}

Original: "${request.originalText}"
Translation: "${request.userTranslation}"`
        }
      ],
      temperature: 0.3,
      max_tokens: 400,
    });

    const retryContent = retryResponse.choices[0]?.message?.content;
    if (!retryContent) {
      throw new Error('Failed to get correction after retry');
    }

    try {
      const retryParsed = JSON.parse(retryContent);
      return {
        accuracyScore: retryParsed.accuracyScore || 0.5,
        feedback: retryParsed.feedback || 'Translation evaluated',
        correctedVersion: retryParsed.correctedVersion,
        grammarFeedback: retryParsed.grammarFeedback || [],
        suggestions: retryParsed.suggestions || []
      };
    } catch (retryError) {
      console.error('Correction retry also failed:', retryContent);
      // Fallback response
      return {
        accuracyScore: 0.5,
        feedback: 'Your translation has been noted. Keep practicing!',
        correctedVersion: null,
        grammarFeedback: [],
        suggestions: ['Continue practicing Japanese translations']
      };
    }
  }
}