import { NextRequest, NextResponse } from "next/server";
import { correctTranslation } from "@/lib/openai";
import { grammarPoints } from "@/data/grammarPoints";
import { AUTH_COOKIE_NAME, validateAuthSession } from "@/lib/auth";
import { updateUserProgress } from "@/lib/adaptive";
import { prisma } from "@/lib/prisma";
import {
  checkRateLimit,
  getRateLimit,
  getRateLimitIdentifier,
} from "@/lib/rate-limit";
import { computeAttemptXP } from "@/lib/progression";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      originalText,
      originalLanguage,
      userTranslation,
      targetLanguage,
      grammarPointsUsed,
      expectedTranslations,
    } = body;

    if (
      !originalText ||
      !originalLanguage ||
      !userTranslation ||
      !targetLanguage
    ) {
      return NextResponse.json(
        { error: "Missing required parameters" },
        { status: 400 }
      );
    }

    // Try to get authenticated user for progress tracking
    const authToken = request.cookies.get(AUTH_COOKIE_NAME)?.value;
    let userId: string | null = null;

    if (authToken) {
      userId = await validateAuthSession(authToken);
    }

    // Check rate limit (same limits as sentence generation)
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

    const correction = await correctTranslation(
      {
        originalText,
        originalLanguage,
        userTranslation,
        targetLanguage,
        grammarPointsUsed: grammarPointsUsed || [],
        expectedTranslations: expectedTranslations || [],
      },
      grammarPoints
    );

    const responsePayload: Record<string, unknown> = { ...correction };

    // Update user progress if authenticated
    if (userId) {
      try {
        const masteryBefore = grammarPointsUsed?.length
          ? await prisma.grammarMastery.findMany({
              where: {
                userId,
                grammarPointId: { in: grammarPointsUsed },
              },
            })
          : [];

        // Save practice attempt
        await prisma.practiceAttempt.create({
          data: {
            userId,
            originalText,
            originalLanguage,
            userTranslation,
            aiFeedback: correction.feedback,
            accuracyScore: correction.accuracyScore,
            correctedVersion: correction.correctedVersion,
            grammarPointsUsed: grammarPointsUsed || [],
            targetLanguage,
          },
        });

        // Update grammar mastery
        if (grammarPointsUsed && grammarPointsUsed.length > 0) {
          await updateUserProgress(
            userId,
            grammarPointsUsed,
            correction.accuracyScore
          );
        }

        const masteryAfter = grammarPointsUsed?.length
          ? await prisma.grammarMastery.findMany({
              where: {
                userId,
                grammarPointId: { in: grammarPointsUsed },
              },
            })
          : [];

        const beforeMap = new Map(
          masteryBefore.map((entry) => [entry.grammarPointId, entry.masteryLevel])
        );

        const masteryChanges = masteryAfter
          .map((entry) => {
            const before = beforeMap.get(entry.grammarPointId) ?? 0;
            const delta = entry.masteryLevel - before;
            const grammarPoint = grammarPoints.find(
              (point) => point.id === entry.grammarPointId
            );

            return {
              id: entry.grammarPointId,
              name: grammarPoint?.name ?? entry.grammarPointId,
              delta,
              masteryLevel: entry.masteryLevel,
            };
          })
          .filter((entry) => entry.delta !== 0)
          .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

        responsePayload.progressUpdate = {
          xpGain: computeAttemptXP({ accuracy: correction.accuracyScore }),
          masteryChanges: masteryChanges.slice(0, 3),
        };
      } catch (error) {
        console.error("Error updating user progress:", error);
        // Don't fail the request if progress tracking fails
      }
    }

    const response = NextResponse.json(responsePayload);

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
    console.error("Error correcting translation:", error);

    const message =
      error instanceof Error
        ? error.message
        : "Failed to correct translation";

    return NextResponse.json(
      { error: message },
      {
        status: message.includes("AI") ? 503 : 500,
      }
    );
  }
}
