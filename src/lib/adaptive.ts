import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { grammarPoints, type JLPTLevel } from "@/data/grammarPoints";
import {
  decayWeight,
  evaluateRankProgress,
  getGrammarPointsForRank,
  getMasteryBand,
  getNextJlptRank,
  getRankDifficultyScore,
  masteryDeltaFromAccuracy,
  type GrammarProgressSnapshot,
} from "@/lib/progression";
import {
  placementRank,
  derivePlacementSeeds,
  type PlacementAnswerRecord,
} from "@/lib/placement";

type GrammarMasteryRecord = {
  grammarPointId: string;
  accuracy: number;
  attempts: number;
  masteryLevel: number;
  lastPracticed: Date;
};

type ScoredAttempt = {
  originalLanguage: string;
  targetLanguage: string;
  accuracyScore: number;
};

function summarizeAccuracy(attempts: ScoredAttempt[]) {
  const count = attempts.length;
  return {
    count,
    averageAccuracy: count
      ? attempts.reduce((sum, attempt) => sum + attempt.accuracyScore, 0) / count
      : null,
  };
}

function accuracyByDirection(attempts: ScoredAttempt[]) {
  const summary = (source: string, target: string) =>
    summarizeAccuracy(
      attempts.filter(
        (a) => a.originalLanguage === source && a.targetLanguage === target,
      ),
    );
  return {
    "jp-to-en": summary("ja", "en"),
    "en-to-jp": summary("en", "ja"),
  };
}

export interface UserLearningProfile {
  userId: string;
  rank: JLPTLevel;
  nextRank: JLPTLevel | null;
  rankReason: string;
  rankProgress: {
    rank: JLPTLevel;
    nextRank: JLPTLevel | null;
    masteredPoints: number;
    totalPoints: number;
    progressPercent: number;
    promotionThreshold: number;
    pointsToPromotion: number;
  };
  suggestedDifficulty: number;
  overallLevel: number;
  jlptEstimate: JLPTLevel;
  placementLevel: number;
  placementLabel: string;
  totalAttempts: number;
  averageAccuracy: number;
  directionStats: ReturnType<typeof accuracyByDirection>;
  totalMasteredPoints: number;
  totalGrammarPoints: number;
  weakGrammarPoints: string[];
  strongGrammarPoints: string[];
  draggingGrammarPoints: string[];
  nextRankPreviewPoints: string[];
  reviewQueue: string[];
  recentGrammarPointIds: string[];
  grammarProgress: GrammarProgressSnapshot[];
}

export async function getUserLearningProfile(
  userId: string,
): Promise<UserLearningProfile> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      grammarMastery: true,
      _count: { select: { practiceAttempts: true } },
      practiceAttempts: {
        orderBy: { createdAt: "desc" },
        take: 50,
        select: {
          originalLanguage: true,
          targetLanguage: true,
          accuracyScore: true,
          grammarPointsUsed: true,
        },
      },
    },
  });

  if (!user) {
    throw new Error("User not found");
  }

  const grammarMastery =
    user.grammarMastery as unknown as GrammarMasteryRecord[];
  const recentAttempts = user.practiceAttempts;
  const placementLevel =
    (user as typeof user & { placementLevel?: number }).placementLevel ?? 25;
  const placementLabel =
    (user as typeof user & { placementLabel?: string }).placementLabel ??
    "Complete beginner";
  const averageAccuracy = summarizeAccuracy(recentAttempts).averageAccuracy ?? 0;

  const masteryMap = new Map(
    grammarMastery.map((entry) => [entry.grammarPointId, entry]),
  );
  const grammarProgress: GrammarProgressSnapshot[] = grammarPoints.map(
    (point) => {
      const existing = masteryMap.get(point.id);
      const masteryLevel = existing?.masteryLevel ?? 0;
      const accuracy = existing?.accuracy ?? 0;
      const attempts = existing?.attempts ?? 0;
      const lastPracticed = existing?.lastPracticed ?? new Date(0);

      return {
        grammarPointId: point.id,
        name: point.name,
        jlptLevel: point.jlptLevel,
        masteryLevel,
        accuracy,
        attempts,
        lastPracticed,
        band: getMasteryBand(masteryLevel),
      };
    },
  );

  const rankEvaluation = evaluateRankProgress(
    grammarProgress,
    placementRank(placementLevel),
  );
  const recentGrammarPointIds = recentAttempts
    .slice(0, 6)
    .flatMap((attempt) => attempt.grammarPointsUsed);
  const reviewQueue = Array.from(
    new Set(
      recentAttempts
        .filter((attempt) => attempt.accuracyScore < 0.72)
        .flatMap((attempt) => attempt.grammarPointsUsed),
    ),
  );

  const weakGrammarPoints = grammarProgress
    .filter((point) => point.attempts >= 2 && point.band !== "mastered")
    .sort((a, b) => a.masteryLevel - b.masteryLevel || a.accuracy - b.accuracy)
    .slice(0, 10)
    .map((point) => point.grammarPointId);

  const strongGrammarPoints = grammarProgress
    .filter((point) => point.band === "mastered" || point.band === "strong")
    .sort((a, b) => b.masteryLevel - a.masteryLevel || b.accuracy - a.accuracy)
    .slice(0, 10)
    .map((point) => point.grammarPointId);

  return {
    userId,
    rank: rankEvaluation.rank,
    nextRank: rankEvaluation.nextRank,
    rankReason: rankEvaluation.reason,
    rankProgress: rankEvaluation.currentRankProgress,
    suggestedDifficulty: getRankDifficultyScore(
      rankEvaluation.rank,
      rankEvaluation.currentRankProgress.progressPercent,
    ),
    overallLevel: user.overallLevel,
    jlptEstimate: rankEvaluation.rank,
    placementLevel,
    placementLabel,
    totalAttempts: user._count.practiceAttempts,
    averageAccuracy,
    directionStats: accuracyByDirection(recentAttempts),
    totalMasteredPoints: rankEvaluation.masteredPointIds.length,
    totalGrammarPoints: grammarPoints.length,
    weakGrammarPoints,
    strongGrammarPoints,
    draggingGrammarPoints: rankEvaluation.draggingPointIds,
    nextRankPreviewPoints: rankEvaluation.nextRankPreviewIds,
    reviewQueue,
    recentGrammarPointIds,
    grammarProgress,
  };
}

export function selectAdaptiveGrammarPoints(
  profile: UserLearningProfile,
): string[] {
  const currentRankIndex = ["N5", "N4", "N3", "N2", "N1"].indexOf(profile.rank);
  const nextRank = getNextJlptRank(profile.rank);
  const recentSet = new Set(profile.recentGrammarPointIds.slice(0, 3));

  const scoreCandidate = (point: GrammarProgressSnapshot) => {
    let score = 0;
    if (profile.reviewQueue.includes(point.grammarPointId)) score += 45;
    if (point.jlptLevel === profile.rank) score += 35;
    if (getLevelIndex(point.jlptLevel) < currentRankIndex) score += 12;
    if (nextRank && point.jlptLevel === nextRank) score += 8;
    if (point.band === "learning") score += 20;
    if (point.band === "familiar") score += 26;
    if (point.band === "strong") score += 18;
    if (point.masteryLevel >= 70 && point.masteryLevel < 80) score += 20;
    if (recentSet.has(point.grammarPointId)) score -= 30;
    score += Math.min(12, Math.round((1 - point.accuracy) * 12));
    score += Math.min(
      8,
      Math.round(decayWeight(point.lastPracticed, new Date(), 7) * 8),
    );
    return score;
  };

  const currentRankPoints = profile.grammarProgress
    .filter((point) => point.jlptLevel === profile.rank)
    .sort((a, b) => scoreCandidate(b) - scoreCandidate(a));

  const reviewPoints = profile.grammarProgress
    .filter(
      (point) =>
        profile.reviewQueue.includes(point.grammarPointId) &&
        getLevelIndex(point.jlptLevel) <= currentRankIndex,
    )
    .sort((a, b) => scoreCandidate(b) - scoreCandidate(a));

  const stabilizingPoints = currentRankPoints.filter(
    (point) => point.masteryLevel >= 60 && point.masteryLevel < 80,
  );

  const previewPoints = nextRank
    ? profile.grammarProgress
        .filter((point) => point.jlptLevel === nextRank)
        .sort((a, b) => scoreCandidate(b) - scoreCandidate(a))
    : [];

  const selected: string[] = [];
  const pushUnique = (id?: string) => {
    if (id && !selected.includes(id)) selected.push(id);
  };

  pushUnique(reviewPoints[0]?.grammarPointId);
  pushUnique(
    stabilizingPoints[0]?.grammarPointId ??
      currentRankPoints[0]?.grammarPointId,
  );

  const allowPreview =
    Boolean(nextRank) &&
    (profile.rankProgress.progressPercent >= 25 || profile.totalAttempts >= 8);
  if (allowPreview) {
    pushUnique(previewPoints[0]?.grammarPointId);
  }

  for (const point of [
    ...reviewPoints,
    ...currentRankPoints,
    ...previewPoints,
  ]) {
    if (selected.length >= 3) break;
    pushUnique(point.grammarPointId);
  }

  if (selected.length === 0) {
    return getGrammarPointsForRank(profile.rank)
      .slice(0, 3)
      .map((point) => point.id);
  }

  return selected.slice(0, 3);
}

export async function updateUserProgress(
  userId: string,
  grammarPointsUsed: string[],
  accuracyScore: number,
  db: Prisma.TransactionClient,
): Promise<void> {
  for (const grammarPointId of grammarPointsUsed) {
    const existing = await db.grammarMastery.findUnique({
      where: {
        userId_grammarPointId: {
          userId,
          grammarPointId,
        },
      },
    });

    if (existing) {
      const newAttempts = existing.attempts + 1;
      const newAccuracy =
        (existing.accuracy * existing.attempts + accuracyScore) / newAttempts;
      const delta = masteryDeltaFromAccuracy(accuracyScore, existing.attempts);
      const newMasteryLevel = Math.min(
        100,
        Math.max(0, Math.round(existing.masteryLevel + delta)),
      );

      await db.grammarMastery.update({
        where: { id: existing.id },
        data: {
          accuracy: newAccuracy,
          attempts: newAttempts,
          masteryLevel: newMasteryLevel,
          lastPracticed: new Date(),
        },
      });
    } else {
      await db.grammarMastery.create({
        data: {
          userId,
          grammarPointId,
          accuracy: accuracyScore,
          attempts: 1,
          masteryLevel: Math.round(
            Math.max(
              0,
              Math.min(
                100,
                (accuracyScore >= 0.6 ? 10 : 0) +
                  masteryDeltaFromAccuracy(accuracyScore, 0),
              ),
            ),
          ),
          lastPracticed: new Date(),
        },
      });
    }
  }

  await updateUserOverallLevel(userId, db);
}

export async function seedUserProgressFromPlacement(
  userId: string,
  answers: PlacementAnswerRecord[],
): Promise<void> {
  if (answers.length === 0) return;

  const existingCount = await prisma.grammarMastery.count({
    where: { userId },
  });

  if (existingCount > 0) {
    return;
  }

  const seeds = derivePlacementSeeds(answers);

  for (const seed of seeds) {
    await prisma.grammarMastery.upsert({
      where: {
        userId_grammarPointId: {
          userId,
          grammarPointId: seed.grammarPointId,
        },
      },
      update: {},
      create: {
        userId,
        grammarPointId: seed.grammarPointId,
        accuracy: seed.accuracy,
        attempts: seed.attempts,
        masteryLevel: seed.masteryLevel,
        lastPracticed: new Date(),
      },
    });
  }

  await updateUserOverallLevel(userId);
}

async function updateUserOverallLevel(
  userId: string,
  db: Prisma.TransactionClient = prisma,
): Promise<void> {
  const grammarMastery = (await db.grammarMastery.findMany({
    where: { userId },
  })) as unknown as GrammarMasteryRecord[];

  if (grammarMastery.length === 0) return;

  const now = new Date();
  let weightedSum = 0;
  let weightTotal = 0;
  for (const gm of grammarMastery) {
    const w = decayWeight(gm.lastPracticed, now, 30);
    weightedSum += gm.masteryLevel * w;
    weightTotal += w;
  }
  const averageMastery = weightTotal > 0 ? weightedSum / weightTotal : 0;
  const overallLevel = Math.min(100, Math.max(0, Math.round(averageMastery)));

  const snapshots: GrammarProgressSnapshot[] = grammarPoints.map((point) => {
    const existing = grammarMastery.find(
      (entry) => entry.grammarPointId === point.id,
    );
    const masteryLevel = existing?.masteryLevel ?? 0;
    return {
      grammarPointId: point.id,
      name: point.name,
      jlptLevel: point.jlptLevel,
      masteryLevel,
      accuracy: existing?.accuracy ?? 0,
      attempts: existing?.attempts ?? 0,
      lastPracticed: existing?.lastPracticed ?? new Date(0),
      band: getMasteryBand(masteryLevel),
    };
  });

  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: { placementLevel: true },
  });
  const rankEvaluation = evaluateRankProgress(
    snapshots,
    placementRank(user.placementLevel),
  );

  await db.user.update({
    where: { id: userId },
    data: {
      overallLevel,
      jlptEstimate: rankEvaluation.rank,
    },
  });
}

function getLevelIndex(level: JLPTLevel): number {
  const order: JLPTLevel[] = ["N5", "N4", "N3", "N2", "N1"];
  return order.indexOf(level);
}
