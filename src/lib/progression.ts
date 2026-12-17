import { grammarPoints, type JLPTLevel } from "@/data/grammarPoints";

export interface LevelInfo {
  level: number;
  currentLevelXP: number;
  nextLevelXP: number;
  progressPercent: number;
}

export type MasteryBand = "learning" | "familiar" | "strong" | "mastered";

export interface GrammarProgressSnapshot {
  grammarPointId: string;
  name: string;
  jlptLevel: JLPTLevel;
  masteryLevel: number;
  accuracy: number;
  attempts: number;
  lastPracticed: Date;
  band: MasteryBand;
}

export interface RankProgress {
  rank: JLPTLevel;
  nextRank: JLPTLevel | null;
  masteredPoints: number;
  totalPoints: number;
  progressPercent: number;
  promotionThreshold: number;
  pointsToPromotion: number;
}

export interface RankEvaluation {
  rank: JLPTLevel;
  nextRank: JLPTLevel | null;
  currentRankProgress: RankProgress;
  reason: string;
  draggingPointIds: string[];
  nextRankPreviewIds: string[];
  masteredPointIds: string[];
}

export const JLPT_RANK_ORDER: JLPTLevel[] = ["N5", "N4", "N3", "N2", "N1"];
export const MASTERY_THRESHOLDS = {
  learning: 0,
  familiar: 40,
  strong: 65,
  mastered: 80,
} as const;
export const RANK_PROMOTION_COVERAGE = 0.8;

const BASE_XP_PER_LEVEL = 100;
const GROWTH_POWER = 1.5;

export function xpForLevel(level: number): number {
  if (level <= 1) return 0;
  let total = 0;
  for (let k = 1; k < level; k++) {
    total += Math.floor(BASE_XP_PER_LEVEL * Math.pow(k, GROWTH_POWER));
  }
  return total;
}

export function getLevelFromXP(totalXP: number): LevelInfo {
  if (totalXP <= 0) {
    return {
      level: 1,
      currentLevelXP: 0,
      nextLevelXP: xpForLevel(2),
      progressPercent: 0,
    };
  }

  let level = 1;
  while (xpForLevel(level + 1) <= totalXP) {
    level += 1;
    if (level > 9999) break;
  }

  const currentLevelXPThreshold = xpForLevel(level);
  const nextLevelXPThreshold = xpForLevel(level + 1);
  const progress = Math.max(
    0,
    Math.min(
      1,
      (totalXP - currentLevelXPThreshold) /
        (nextLevelXPThreshold - currentLevelXPThreshold),
    ),
  );

  return {
    level,
    currentLevelXP: currentLevelXPThreshold,
    nextLevelXP: nextLevelXPThreshold,
    progressPercent: Math.round(progress * 100),
  };
}

export function decayWeight(
  practiceDate: Date,
  now: Date = new Date(),
  halfLifeDays = 21,
): number {
  const msPerDay = 24 * 60 * 60 * 1000;
  const ageDays = (now.getTime() - practiceDate.getTime()) / msPerDay;
  const lambda = Math.log(2) / halfLifeDays;
  return Math.exp(-lambda * ageDays);
}

export function computeAttemptXP(params: {
  accuracy: number;
  difficulty?: number;
  streakDays?: number;
}): number {
  const accuracyClamped = Math.max(0, Math.min(1, params.accuracy));
  const base = 8;
  const accuracyBonus = Math.floor(accuracyClamped * 20);
  const difficultyMultiplier = params.difficulty
    ? 1 + (Math.max(1, Math.min(5, params.difficulty)) - 1) * 0.1
    : 1;
  const streakDays = params.streakDays ? Math.max(0, params.streakDays) : 0;
  const streakBonus = Math.min(20, Math.floor(streakDays / 3) * 2);
  const xp = (base + accuracyBonus + streakBonus) * difficultyMultiplier;
  return Math.round(xp);
}

export function masteryDeltaFromAccuracy(
  accuracy: number,
  attemptsSoFar: number,
): number {
  const a = Math.max(0, Math.min(1, accuracy));
  const confidence = Math.min(1, attemptsSoFar / 10);
  const raw = (a - 0.6) * 15;
  return raw * (0.5 + confidence * 0.5);
}

export function getMasteryBand(masteryLevel: number): MasteryBand {
  if (masteryLevel >= MASTERY_THRESHOLDS.mastered) return "mastered";
  if (masteryLevel >= MASTERY_THRESHOLDS.strong) return "strong";
  if (masteryLevel >= MASTERY_THRESHOLDS.familiar) return "familiar";
  return "learning";
}

export function getNextJlptRank(rank: JLPTLevel): JLPTLevel | null {
  const index = JLPT_RANK_ORDER.indexOf(rank);
  return index >= 0 && index < JLPT_RANK_ORDER.length - 1
    ? JLPT_RANK_ORDER[index + 1]
    : null;
}

export function getGrammarPointsForRank(rank: JLPTLevel) {
  return grammarPoints.filter((point) => point.jlptLevel === rank);
}

export function evaluateRankProgress(
  snapshots: GrammarProgressSnapshot[],
  startingRank: JLPTLevel = "N5",
): RankEvaluation {
  const snapshotMap = new Map(
    snapshots.map((item) => [item.grammarPointId, item]),
  );
  let rank = startingRank;

  for (
    let i = JLPT_RANK_ORDER.indexOf(startingRank);
    i < JLPT_RANK_ORDER.length - 1;
    i++
  ) {
    const level = JLPT_RANK_ORDER[i];
    const levelPoints = getGrammarPointsForRank(level);
    const masteredCount = levelPoints.filter((point) => {
      const snapshot = snapshotMap.get(point.id);
      return (snapshot?.masteryLevel ?? 0) >= MASTERY_THRESHOLDS.mastered;
    }).length;

    const coverage =
      levelPoints.length > 0 ? masteredCount / levelPoints.length : 0;

    if (coverage >= RANK_PROMOTION_COVERAGE) {
      rank = JLPT_RANK_ORDER[i + 1];
      continue;
    }

    break;
  }

  const nextRank = getNextJlptRank(rank);
  const currentRankPoints = getGrammarPointsForRank(rank);
  const masteredCurrentRank = currentRankPoints.filter((point) => {
    const snapshot = snapshotMap.get(point.id);
    return (snapshot?.masteryLevel ?? 0) >= MASTERY_THRESHOLDS.mastered;
  }).length;
  const currentRankProgress = {
    rank,
    nextRank,
    masteredPoints: masteredCurrentRank,
    totalPoints: currentRankPoints.length,
    progressPercent:
      currentRankPoints.length > 0
        ? Math.round((masteredCurrentRank / currentRankPoints.length) * 100)
        : 0,
    promotionThreshold: Math.ceil(
      currentRankPoints.length * RANK_PROMOTION_COVERAGE,
    ),
    pointsToPromotion: Math.max(
      0,
      Math.ceil(currentRankPoints.length * RANK_PROMOTION_COVERAGE) -
        masteredCurrentRank,
    ),
  };

  const draggingPointIds = currentRankPoints
    .map((point) => snapshotMap.get(point.id))
    .filter((item): item is GrammarProgressSnapshot => Boolean(item))
    .filter((item) => item.masteryLevel < MASTERY_THRESHOLDS.mastered)
    .sort((a, b) => a.masteryLevel - b.masteryLevel || a.accuracy - b.accuracy)
    .slice(0, 5)
    .map((item) => item.grammarPointId);

  const nextRankPreviewIds = nextRank
    ? getGrammarPointsForRank(nextRank)
        .map((point) => snapshotMap.get(point.id))
        .filter((item): item is GrammarProgressSnapshot => Boolean(item))
        .filter((item) => item.attempts > 0 || item.masteryLevel > 0)
        .sort(
          (a, b) => b.masteryLevel - a.masteryLevel || b.attempts - a.attempts,
        )
        .slice(0, 5)
        .map((item) => item.grammarPointId)
    : [];

  const masteredPointIds = snapshots
    .filter((item) => item.masteryLevel >= MASTERY_THRESHOLDS.mastered)
    .map((item) => item.grammarPointId);

  const reason = nextRank
    ? currentRankProgress.pointsToPromotion > 0
      ? `Master ${currentRankProgress.pointsToPromotion} more ${rank} grammar point${currentRankProgress.pointsToPromotion === 1 ? "" : "s"} to reach ${nextRank}.`
      : `You have enough mastered ${rank} points to preview ${nextRank}, so practice can start introducing it.`
    : `You are practicing at ${rank}. Keep refining weaker points to stabilize advanced grammar.`;

  return {
    rank,
    nextRank,
    currentRankProgress,
    reason,
    draggingPointIds,
    nextRankPreviewIds,
    masteredPointIds,
  };
}

export function getRankDifficultyScore(
  rank: JLPTLevel,
  progressPercent = 0,
): number {
  const baseByRank: Record<JLPTLevel, number> = {
    N5: 25,
    N4: 40,
    N3: 55,
    N2: 70,
    N1: 85,
  };

  return Math.min(100, baseByRank[rank] + Math.round(progressPercent * 0.12));
}
