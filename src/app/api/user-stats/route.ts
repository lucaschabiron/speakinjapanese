import { NextRequest, NextResponse } from "next/server";
import { AUTH_COOKIE_NAME, validateAuthSession } from "@/lib/auth";
import { computeAttemptXP, getLevelFromXP } from "@/lib/progression";
import { getUserLearningProfile } from "@/lib/adaptive";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest) {
  try {
    const authToken = request.cookies.get(AUTH_COOKIE_NAME)?.value;
    if (!authToken) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 },
      );
    }

    const userId = await validateAuthSession(authToken);
    if (!userId) {
      return NextResponse.json(
        { error: "Invalid authentication" },
        { status: 401 },
      );
    }

    const profile = await getUserLearningProfile(userId);
    const attempts = await prisma.practiceAttempt.findMany({
      where: { userId },
      select: { accuracyScore: true },
    });
    const totalXP = attempts.reduce(
      (sum, attempt) =>
        sum + computeAttemptXP({ accuracy: attempt.accuracyScore }),
      0,
    );
    const levelInfo = getLevelFromXP(totalXP);
    const progressById = new Map(
      profile.grammarProgress.map((point) => [point.grammarPointId, point]),
    );

    const toDisplayPoint = (id: string) => {
      const point = progressById.get(id);
      if (!point) return null;
      return {
        id: point.grammarPointId,
        name: point.name,
        accuracy: point.accuracy,
        attempts: point.attempts,
        masteryLevel: point.masteryLevel,
        jlptLevel: point.jlptLevel,
      };
    };

    const userStats = {
      totalAttempts: profile.totalAttempts,
      averageAccuracy: profile.averageAccuracy,
      directionStats: profile.directionStats,
      strongGrammarPoints: profile.strongGrammarPoints
        .map(toDisplayPoint)
        .filter(Boolean),
      weakGrammarPoints: profile.weakGrammarPoints
        .map(toDisplayPoint)
        .filter(Boolean),
      draggingGrammarPoints: profile.draggingGrammarPoints
        .map(toDisplayPoint)
        .filter(Boolean),
      nextRankPreviewPoints: profile.nextRankPreviewPoints
        .map(toDisplayPoint)
        .filter(Boolean),
      totalXP,
      level: levelInfo.level,
      placementLevel: profile.placementLevel,
      placementLabel: profile.placementLabel,
      rank: profile.rank,
      nextRank: profile.nextRank,
      rankReason: profile.rankReason,
      rankProgress: profile.rankProgress,
      totalMasteredPoints: profile.totalMasteredPoints,
      totalGrammarPoints: profile.totalGrammarPoints,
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
      { status: 500 },
    );
  }
}
