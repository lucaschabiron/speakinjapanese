import { NextRequest, NextResponse } from "next/server";
import { generateSentence } from "@/lib/openai";
import { grammarPoints } from "@/data/grammarPoints";
import { validateAuthSession } from "@/lib/auth";
import {
  getUserLearningProfile,
  selectAdaptiveGrammarPoints,
} from "@/lib/adaptive";
import {
  checkRateLimit,
  getRateLimit,
  getRateLimitIdentifier,
} from "@/lib/rate-limit";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { translationDirection, difficulty } = body;
    let { targetGrammarPoints, userLevel } = body;

    if (!translationDirection) {
      return NextResponse.json(
        { error: "Translation direction is required" },
        { status: 400 }
      );
    }

    // Try to get authenticated user for adaptive learning
    const authToken = request.cookies.get("auth-token")?.value;
    let userId: string | null = null;

    if (authToken) {
      userId = await validateAuthSession(authToken);
    }

    // Check rate limit
    const rateLimitConfig = getRateLimit(userId || undefined);
    const identifier = getRateLimitIdentifier(request, userId || undefined);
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
        }
      );
    }

    // Determine grammar points to use
    if (targetGrammarPoints && targetGrammarPoints.length > 0) {
      // Use manually selected grammar points
      userLevel = userLevel || 25;
    } else if (userId) {
      // Use adaptive learning if user is authenticated and no manual selection
      try {
        const profile = await getUserLearningProfile(userId);
        targetGrammarPoints = selectAdaptiveGrammarPoints(profile);
        userLevel = profile.overallLevel;
      } catch {
        console.log("Failed to get adaptive grammar points, using defaults");
        // Fall back to defaults if adaptive learning fails
        targetGrammarPoints = ["particle_wa", "present_tense", "desu_dearu"];
        userLevel = userLevel || 25;
      }
    } else {
      // Use defaults for anonymous users without manual selection
      targetGrammarPoints = ["particle_wa", "present_tense", "desu_dearu"];
      userLevel = userLevel || 25;
    }

    const sentence = await generateSentence(
      {
        targetGrammarPoints,
        userLevel,
        translationDirection,
        difficulty,
      },
      grammarPoints
    );

    const response = NextResponse.json(sentence);

    // Add rate limit headers to successful responses
    response.headers.set(
      "X-RateLimit-Limit",
      rateLimitConfig.maxRequests.toString()
    );
    response.headers.set(
      "X-RateLimit-Remaining",
      rateLimitResult.remaining.toString()
    );
    response.headers.set(
      "X-RateLimit-Reset",
      rateLimitResult.resetTime.toString()
    );

    return response;
  } catch (error) {
    console.error("Error generating sentence:", error);
    return NextResponse.json(
      { error: "Failed to generate sentence" },
      { status: 500 }
    );
  }
}
