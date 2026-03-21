import { prisma } from "./prisma";
import { grammarPoints, JLPTLevel } from "@/data/grammarPoints";
import { masteryDeltaFromAccuracy, decayWeight } from "@/lib/progression";
import { derivePlacementSeeds, type PlacementAnswerRecord } from "@/lib/placement";

type GrammarMasteryRecord = {
  grammarPointId: string;
  accuracy: number;
  attempts: number;
  masteryLevel: number;
  lastPracticed: Date;
};

type PracticeAttemptRecord = {
  accuracyScore: number;
};

export interface UserLearningProfile {
  userId: string;
  overallLevel: number;
  jlptEstimate: JLPTLevel;
  placementLevel: number;
  placementLabel: string;
  totalAttempts: number;
  weakGrammarPoints: string[];
  strongGrammarPoints: string[];
  averageAccuracy: number;
}

export async function getUserLearningProfile(
  userId: string
): Promise<UserLearningProfile> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      grammarMastery: true,
      practiceAttempts: {
        orderBy: { createdAt: "desc" },
        take: 50, // Last 50 attempts for recent performance
      },
    },
  });

  if (!user) {
    throw new Error("User not found");
  }

  const grammarMastery: GrammarMasteryRecord[] =
    user.grammarMastery as unknown as GrammarMasteryRecord[];
  const recentAttempts: PracticeAttemptRecord[] =
    user.practiceAttempts as unknown as PracticeAttemptRecord[];
  const placementLevel =
    (user as typeof user & { placementLevel?: number }).placementLevel ?? 25;
  const placementLabel =
    (user as typeof user & { placementLabel?: string }).placementLabel ??
    "Complete beginner";

  // Calculate average accuracy from recent attempts
  const averageAccuracy =
    recentAttempts.length > 0
      ? recentAttempts.reduce(
          (sum: number, attempt: PracticeAttemptRecord) =>
            sum + attempt.accuracyScore,
          0
        ) / recentAttempts.length
      : 0;

  // Identify weak and strong grammar points
  const weakGrammarPoints = grammarMastery
    .filter((gm: GrammarMasteryRecord) => gm.attempts >= 3 && gm.accuracy < 0.6)
    .sort(
      (a: GrammarMasteryRecord, b: GrammarMasteryRecord) =>
        a.accuracy - b.accuracy
    )
    .slice(0, 10)
    .map((gm: GrammarMasteryRecord) => gm.grammarPointId);

  const strongGrammarPoints = grammarMastery
    .filter(
      (gm: GrammarMasteryRecord) => gm.attempts >= 3 && gm.accuracy >= 0.8
    )
    .map((gm: GrammarMasteryRecord) => gm.grammarPointId);

  return {
    userId,
    overallLevel: user.overallLevel,
    jlptEstimate: user.jlptEstimate as JLPTLevel,
    placementLevel,
    placementLabel,
    totalAttempts: recentAttempts.length,
    weakGrammarPoints,
    strongGrammarPoints,
    averageAccuracy,
  };
}

export function selectAdaptiveGrammarPoints(
  profile: UserLearningProfile
): string[] {
  const { weakGrammarPoints, strongGrammarPoints, jlptEstimate } = profile;

  // Filter grammar points by JLPT level appropriateness
  const appropriateGrammarPoints = grammarPoints
    .filter((gp) => {
      const levelOrder: JLPTLevel[] = ["N5", "N4", "N3", "N2", "N1"];
      const currentLevelIndex = levelOrder.indexOf(jlptEstimate);
      const grammarLevelIndex = levelOrder.indexOf(gp.jlptLevel);

      // Include current level and one level above/below
      return Math.abs(currentLevelIndex - grammarLevelIndex) <= 1;
    })
    .map((gp) => gp.id);

  let selectedPoints: string[] = [];

  // Prioritize weak grammar points (70% of selection)
  if (weakGrammarPoints.length > 0) {
    const weakCount = Math.min(2, weakGrammarPoints.length);
    selectedPoints = [...weakGrammarPoints.slice(0, weakCount)];
  }

  // Add some review points from strong areas (30% of selection)
  if (strongGrammarPoints.length > 0 && selectedPoints.length < 3) {
    const reviewPoints = strongGrammarPoints
      .filter((sp) => !selectedPoints.includes(sp))
      .slice(0, 1);
    selectedPoints = [...selectedPoints, ...reviewPoints];
  }

  // Fill remaining slots with appropriate level grammar points
  if (selectedPoints.length < 3) {
    const remainingPoints = appropriateGrammarPoints
      .filter((ap) => !selectedPoints.includes(ap))
      .slice(0, 3 - selectedPoints.length);
    selectedPoints = [...selectedPoints, ...remainingPoints];
  }

  // Fallback to basic grammar points if still not enough
  if (selectedPoints.length === 0) {
    selectedPoints = ["particle_wa", "present_tense", "desu_dearu"];
  }

  return selectedPoints.slice(0, 3);
}

export async function updateUserProgress(
  userId: string,
  grammarPointsUsed: string[],
  accuracyScore: number
): Promise<void> {
  // Update grammar mastery for each grammar point used
  for (const grammarPointId of grammarPointsUsed) {
    const existing = await prisma.grammarMastery.findUnique({
      where: {
        userId_grammarPointId: {
          userId,
          grammarPointId,
        },
      },
    });

    if (existing) {
      // Update existing mastery record using smoother deltas
      const newAttempts = existing.attempts + 1;
      const newAccuracy =
        (existing.accuracy * existing.attempts + accuracyScore) / newAttempts;
      const delta = masteryDeltaFromAccuracy(accuracyScore, existing.attempts);
      const newMasteryLevel = Math.min(
        100,
        Math.max(0, Math.round(existing.masteryLevel + delta))
      );

      await prisma.grammarMastery.update({
        where: { id: existing.id },
        data: {
          accuracy: newAccuracy,
          attempts: newAttempts,
          masteryLevel: newMasteryLevel,
          lastPracticed: new Date(),
        },
      });
    } else {
      // Create new mastery record
      await prisma.grammarMastery.create({
        data: {
          userId,
          grammarPointId,
          accuracy: accuracyScore,
          attempts: 1,
          masteryLevel: Math.round(
            Math.max(
              0,
              Math.min(100, 10 + masteryDeltaFromAccuracy(accuracyScore, 0))
            )
          ),
          lastPracticed: new Date(),
        },
      });
    }
  }

  // Update user's overall level and JLPT estimate
  await updateUserOverallLevel(userId);
}

export async function seedUserProgressFromPlacement(
  userId: string,
  answers: PlacementAnswerRecord[]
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

async function updateUserOverallLevel(userId: string): Promise<void> {
  const grammarMastery = (await prisma.grammarMastery.findMany({
    where: { userId },
  })) as unknown as GrammarMasteryRecord[];

  if (grammarMastery.length === 0) return;

  // Calculate decay-weighted mastery average to reflect ongoing practice
  const now = new Date();
  let weightedSum = 0;
  let weightTotal = 0;
  for (const gm of grammarMastery as GrammarMasteryRecord[]) {
    const w = decayWeight(gm.lastPracticed, now, 30); // slower decay over ~1 month half-life
    weightedSum += gm.masteryLevel * w;
    weightTotal += w;
  }
  const averageMastery = weightTotal > 0 ? weightedSum / weightTotal : 0;
  const overallLevel = Math.min(100, Math.max(0, Math.round(averageMastery)));

  // Estimate JLPT level based on grammar points mastered
  const masteredGrammarPoints = grammarMastery
    .filter((gm) => gm.masteryLevel >= 70)
    .map((gm) => gm.grammarPointId);

  const jlptEstimate = estimateJLPTLevel(masteredGrammarPoints);

  await prisma.user.update({
    where: { id: userId },
    data: {
      overallLevel,
      jlptEstimate,
    },
  });
}

function estimateJLPTLevel(masteredGrammarPoints: string[]): JLPTLevel {
  const levelCounts = {
    N5: 0,
    N4: 0,
    N3: 0,
    N2: 0,
    N1: 0,
  };

  // Count mastered grammar points by level
  masteredGrammarPoints.forEach((pointId) => {
    const grammarPoint = grammarPoints.find((gp) => gp.id === pointId);
    if (grammarPoint) {
      levelCounts[grammarPoint.jlptLevel]++;
    }
  });

  // Get total grammar points by level
  const totalByLevel = {
    N5: grammarPoints.filter((gp) => gp.jlptLevel === "N5").length,
    N4: grammarPoints.filter((gp) => gp.jlptLevel === "N4").length,
    N3: grammarPoints.filter((gp) => gp.jlptLevel === "N3").length,
    N2: grammarPoints.filter((gp) => gp.jlptLevel === "N2").length,
    N1: grammarPoints.filter((gp) => gp.jlptLevel === "N1").length,
  };

  // Estimate level based on mastery percentage
  if (levelCounts.N1 / totalByLevel.N1 >= 0.7) return "N1";
  if (levelCounts.N2 / totalByLevel.N2 >= 0.7) return "N2";
  if (levelCounts.N3 / totalByLevel.N3 >= 0.7) return "N3";
  if (levelCounts.N4 / totalByLevel.N4 >= 0.7) return "N4";

  return "N5";
}
