import { NextRequest, NextResponse } from "next/server";
import { AUTH_COOKIE_NAME, validateAuthSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { grammarPoints } from "@/data/grammarPoints";
import { computeAttemptXP, getLevelFromXP } from "@/lib/progression";

export async function GET(request: NextRequest) {
  try {
    // Get authenticated user
    const authToken = request.cookies.get(AUTH_COOKIE_NAME)?.value;
    if (!authToken) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }

    const userId = await validateAuthSession(authToken);
    if (!userId) {
      return NextResponse.json(
        { error: "Invalid authentication" },
        { status: 401 }
      );
    }

    const user = (await prisma.user.findUnique({
      where: { id: userId },
    })) as ({ placementLevel?: number; placementLabel?: string } | null);

    // Get user's practice attempts
    const attempts = await prisma.practiceAttempt.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });

    // Note: Grammar mastery data is available for future features

    // Calculate statistics
    const totalAttempts = attempts.length;
    const averageAccuracy =
      totalAttempts > 0
        ? attempts.reduce((sum, attempt) => sum + attempt.accuracyScore, 0) /
          totalAttempts
        : 0;

    // Calculate XP using improved curve
    const totalXP = attempts.reduce((xp, attempt) => {
      const attemptXP = computeAttemptXP({
        accuracy: attempt.accuracyScore,
      });
      return xp + attemptXP;
    }, 0);

    // Analyze grammar points performance
    const grammarPointStats = new Map<
      string,
      { totalScore: number; attempts: number }
    >();

    attempts.forEach((attempt) => {
      attempt.grammarPointsUsed.forEach((grammarPointId: string) => {
        if (!grammarPointStats.has(grammarPointId)) {
          grammarPointStats.set(grammarPointId, { totalScore: 0, attempts: 0 });
        }
        const stats = grammarPointStats.get(grammarPointId)!;
        stats.totalScore += attempt.accuracyScore;
        stats.attempts += 1;
      });
    });

    // Convert to arrays with grammar point names
    const grammarPointPerformance = Array.from(grammarPointStats.entries())
      .map(([id, stats]) => {
        const grammarPoint = grammarPoints.find((gp) => gp.id === id);
        return {
          id,
          name: grammarPoint?.name || id,
          accuracy: stats.totalScore / stats.attempts,
          attempts: stats.attempts,
        };
      })
      .filter((point) => point.attempts >= 2); // Only include points with at least 2 attempts

    // Sort by accuracy to find strong and weak points
    const sortedByAccuracy = [...grammarPointPerformance].sort(
      (a, b) => b.accuracy - a.accuracy
    );

    const strongGrammarPoints = sortedByAccuracy
      .filter((point) => point.accuracy >= 0.7)
      .slice(0, 5);

    const weakGrammarPoints = sortedByAccuracy
      .filter((point) => point.accuracy < 0.6)
      .sort((a, b) => a.accuracy - b.accuracy)
      .slice(0, 5);

    const levelInfo = getLevelFromXP(totalXP);

    const userStats = {
      totalAttempts,
      averageAccuracy,
      strongGrammarPoints,
      weakGrammarPoints,
      totalXP,
      level: levelInfo.level,
      placementLevel: user?.placementLevel ?? 25,
      placementLabel: user?.placementLabel ?? "Complete beginner",
      levelInfo: {
        level: levelInfo.level,
        currentLevelXP: levelInfo.currentLevelXP,
        nextLevelXP: levelInfo.nextLevelXP,
        progressPercent: levelInfo.progressPercent,
        xpToNextLevel: Math.max(0, levelInfo.nextLevelXP - totalXP),
      },
    };

    return NextResponse.json(userStats);
  } catch (error) {
    console.error("Error fetching user stats:", error);
    return NextResponse.json(
      { error: "Failed to fetch user statistics" },
      { status: 500 }
    );
  }
}
