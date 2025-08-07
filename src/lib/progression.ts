export interface LevelInfo {
  level: number;
  currentLevelXP: number;
  nextLevelXP: number;
  progressPercent: number; // 0-100
}

// XP required to reach a given level using a superlinear curve.
// Level 1 starts at 0 XP. Level N requires sum_{k=1..N-1} baseXP * k^growthPower
const BASE_XP_PER_LEVEL = 100;
const GROWTH_POWER = 1.5; // makes later levels meaningfully harder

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
    // avoid infinite loop for extreme XP
    if (level > 9999) break;
  }
  const currentLevelXPThreshold = xpForLevel(level);
  const nextLevelXPThreshold = xpForLevel(level + 1);
  const progress = Math.max(
    0,
    Math.min(
      1,
      (totalXP - currentLevelXPThreshold) /
        (nextLevelXPThreshold - currentLevelXPThreshold)
    )
  );
  return {
    level,
    currentLevelXP: currentLevelXPThreshold,
    nextLevelXP: nextLevelXPThreshold,
    progressPercent: Math.round(progress * 100),
  };
}

// Time-decay weight: newer practice counts more. Half-life in days determines how fast old work decays.
export function decayWeight(
  practiceDate: Date,
  now: Date = new Date(),
  halfLifeDays = 21
): number {
  const msPerDay = 24 * 60 * 60 * 1000;
  const ageDays = (now.getTime() - practiceDate.getTime()) / msPerDay;
  const lambda = Math.log(2) / halfLifeDays;
  return Math.exp(-lambda * ageDays);
}

// Compute XP for a single attempt. Accuracy heavily influences XP; difficulty adds a multiplier; streak grants bonus.
export function computeAttemptXP(params: {
  accuracy: number; // 0..1
  difficulty?: number; // 1..5 scale (optional)
  streakDays?: number; // consecutive daily streak
}): number {
  const accuracyClamped = Math.max(0, Math.min(1, params.accuracy));
  const base = 8; // base XP per attempt
  const accuracyBonus = Math.floor(accuracyClamped * 20); // 0..20
  const difficultyMultiplier = params.difficulty
    ? 1 + (Math.max(1, Math.min(5, params.difficulty)) - 1) * 0.1
    : 1; // +0%..+40%
  const streakDays = params.streakDays ? Math.max(0, params.streakDays) : 0;
  const streakBonus = Math.min(20, Math.floor(streakDays / 3) * 2); // +2 XP per 3-day block, up to +20
  const xp = (base + accuracyBonus + streakBonus) * difficultyMultiplier;
  return Math.round(xp);
}

// Smooth mastery update delta based on accuracy. Positive for >0.7, negative for <0.5, small around mid.
export function masteryDeltaFromAccuracy(
  accuracy: number,
  attemptsSoFar: number
): number {
  const a = Math.max(0, Math.min(1, accuracy));
  const confidence = Math.min(1, attemptsSoFar / 10); // dampen changes early, stabilize later
  // center around 0.6: 0.6 -> ~0 change, 1.0 -> +6, 0.0 -> -6
  const raw = (a - 0.6) * 15;
  return raw * (0.5 + confidence * 0.5); // 50%-100% of raw depending on attempts
}
