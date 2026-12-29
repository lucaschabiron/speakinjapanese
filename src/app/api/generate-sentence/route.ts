import { NextRequest, NextResponse } from "next/server";
import { generateSentence } from "@/lib/openai";
import { getGrammarPointsByLevel, grammarPoints } from "@/data/grammarPoints";
import { AUTH_COOKIE_NAME, validateAuthSession } from "@/lib/auth";
import {
  getUserLearningProfile,
  selectAdaptiveGrammarPoints,
} from "@/lib/adaptive";
import {
  checkRateLimit,
  getRateLimit,
  getRateLimitIdentifier,
} from "@/lib/rate-limit";

function getDefaultGrammarPointsForLevel(userLevel: number): string[] {
  if (userLevel >= 85)
    return ["literary_forms", "advanced_conditionals", "business_keigo"];
  if (userLevel >= 70)
    return getGrammarPointsByLevel("N2").map((point) => point.id);
  if (userLevel >= 55) {
    return ["passive_form", "noni", "tame_ni"];
  }

  if (userLevel >= 40) {
    return ["te_form", "te_iru", "conditional_tara"];
  }

  if (userLevel >= 30) {
    return ["past_tense", "particle_ni", "i_adjectives"];
  }

  return ["particle_wa", "present_tense", "desu_dearu"];
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) ?? {};
    const { translationDirection } = body;
    let { userLevel } = body;

    if (
      !["en-to-jp", "jp-to-en"].includes(translationDirection) ||
      (userLevel !== undefined &&
        (!Number.isFinite(userLevel) || userLevel < 1 || userLevel > 100))
    ) {
      return NextResponse.json(
        { error: "Invalid direction or level" },
        { status: 400 },
      );
    }

    // Try to get authenticated user for adaptive learning
    const authToken = request.cookies.get(AUTH_COOKIE_NAME)?.value;
    let userId: string | null = null;

    if (authToken) {
      userId = await validateAuthSession(authToken);
    }

    // Check rate limit
    const rateLimitConfig = getRateLimit(userId || undefined);
    const identifier =
      "generate-sentence:" +
      getRateLimitIdentifier(request, userId || undefined);
    const rateLimitResult = checkRateLimit(identifier, rateLimitConfig);

    if (!rateLimitResult.allowed) {
      const resetDate = new Date(rateLimitResult.resetTime);
      return NextResponse.json(
        {
          error: "Rate limit exceeded",
          message: userId
            ? `You can make ${
                rateLimitConfig.maxRequests
              } requests per hour. Try again after ${resetDate.toLocaleTimeString()}.`
            : `Free users can make ${
                rateLimitConfig.maxRequests
              } requests per hour. Sign in for higher limits. Try again after ${resetDate.toLocaleTimeString()}.`,
          resetTime: rateLimitResult.resetTime,
        },
        {
          status: 429,
          headers: {
            "X-RateLimit-Limit": rateLimitConfig.maxRequests.toString(),
            "X-RateLimit-Remaining": rateLimitResult.remaining.toString(),
            "X-RateLimit-Reset": rateLimitResult.resetTime.toString(),
          },
        },
      );
    }

    let targetGrammarPoints: string[];

    // Determine grammar points to use
    if (userId) {
      // Use adaptive learning for authenticated users
      try {
        const profile = await getUserLearningProfile(userId);
        targetGrammarPoints = selectAdaptiveGrammarPoints(profile);
        userLevel =
          profile.totalAttempts > 0
            ? profile.suggestedDifficulty
            : profile.placementLevel;
      } catch {
        console.log("Failed to get adaptive grammar points, using defaults");
        // Fall back to defaults if adaptive learning fails
        targetGrammarPoints = getDefaultGrammarPointsForLevel(userLevel || 25);
        userLevel = userLevel || 25;
      }
    } else {
      // Use defaults for anonymous users
      targetGrammarPoints = getDefaultGrammarPointsForLevel(userLevel || 25);
      userLevel = userLevel || 25;
    }

    const sentence = await generateSentence(
      {
        targetGrammarPoints,
        userLevel,
        translationDirection,
      },
      grammarPoints,
    );

    const response = NextResponse.json(sentence);

    // Add rate limit headers to successful responses
    response.headers.set(
      "X-RateLimit-Limit",
      rateLimitConfig.maxRequests.toString(),
    );
    response.headers.set(
      "X-RateLimit-Remaining",
      rateLimitResult.remaining.toString(),
    );
    response.headers.set(
      "X-RateLimit-Reset",
      rateLimitResult.resetTime.toString(),
    );

    return response;
  } catch (error) {
    console.error("Error generating sentence:", error);

    return NextResponse.json(
      { error: "Practice service temporarily unavailable. Please try again." },
      { status: 503 },
    );
  }
}
