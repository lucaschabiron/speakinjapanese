import type { JLPTLevel } from "@/data/grammarPoints";
import type { UserLearningProfile } from "@/lib/adaptive";
import type { Direction } from "@/lib/practice";
import { useState } from "react";
import { LogOut } from "lucide-react";
import { Dialog } from "./Dialog";

interface Point {
  id: string;
  name: string;
  masteryLevel: number;
  jlptLevel: string;
}

export interface UserStats {
  totalAttempts: number;
  averageAccuracy: number;
  directionStats?: UserLearningProfile["directionStats"];
  strongGrammarPoints: Point[];
  weakGrammarPoints: Point[];
  draggingGrammarPoints: Point[];
  nextRankPreviewPoints: Point[];
  totalXP: number;
  level: number;
  rank: JLPTLevel;
  rankReason: string;
  rankProgress: {
    masteredPoints: number;
    totalPoints: number;
    progressPercent: number;
  };
  placementLevel: number;
  levelInfo: { progressPercent: number; xpToNextLevel: number };
}

export function ProfileModal({
  stats,
  onClose,
  onChooseDirection,
  loadingSentence,
}: {
  stats: UserStats;
  onClose: () => void;
  onChooseDirection?: (direction: Direction) => void;
  loadingSentence?: boolean;
}) {
  const [error, setError] = useState(false);
  const { directionStats } = stats;
  async function signOut() {
    try {
      if ((await fetch("/api/auth/signout", { method: "POST" })).ok)
        return window.location.reload();
    } catch {}
    setError(true);
  }
  const groups = [
    {
      title: "Focus next",
      points: stats.weakGrammarPoints.length
        ? stats.weakGrammarPoints
        : stats.draggingGrammarPoints,
    },
    { title: "Strong points", points: stats.strongGrammarPoints },
    { title: "Next level preview", points: stats.nextRankPreviewPoints },
  ];
  return (
    <Dialog title="Your progress" onClose={onClose}>
      <div className="space-y-5">
        <div className="row">
          <strong>
            Level {stats.level} · {stats.totalXP} XP
          </strong>
          <small>{stats.levelInfo.xpToNextLevel} XP to level up</small>
        </div>
        <progress
          aria-label="Level progress"
          value={stats.levelInfo.progressPercent}
          max={100}
        />
        <div className="row">
          <span>
            {stats.totalAttempts}{" "}
            {stats.totalAttempts === 1 ? "attempt" : "attempts"}
          </span>
          <span>
            {stats.totalAttempts === 0
              ? "No attempts yet"
              : `${Math.round(stats.averageAccuracy * 100)}% accuracy`}{" "}
            {stats.totalAttempts > 50 && "(last 50)"}
          </span>
        </div>
        {directionStats && (
          <section className="space-y-3">
            <h3>Accuracy by direction (last 50 attempts)</h3>
            {(["jp-to-en", "en-to-jp"] as const).map((direction) => {
              const { count, averageAccuracy } = directionStats[direction];
              const skill = direction === "jp-to-en" ? "Reading" : "Writing";
              return (
                <div key={direction} className="row flex-wrap">
                  <div>
                    <strong>{skill} Japanese</strong>
                    <p className="text-sm">
                      {averageAccuracy === null
                        ? "No recent attempts"
                        : `${Math.round(averageAccuracy * 100)}% · ${count} ${count === 1 ? "attempt" : "attempts"}`}
                    </p>
                  </div>
                  {onChooseDirection && (
                    <button
                      className="secondary"
                      disabled={loadingSentence}
                      onClick={() => onChooseDirection(direction)}
                    >
                      Practice {skill.toLowerCase()} next
                    </button>
                  )}
                </div>
              );
            })}
          </section>
        )}
        <div className="note">
          <strong>
            {stats.rank} · {stats.rankProgress.masteredPoints} of{" "}
            {stats.rankProgress.totalPoints} concepts mastered
          </strong>
          <p className="mt-1">{stats.rankReason}</p>
        </div>
        {groups.map(
          ({ title, points }) =>
            points.length > 0 && (
              <section key={title}>
                <h3>{title}</h3>
                {points.map((point) => (
                  <div key={point.id} className="row py-1 text-sm">
                    <span>
                      {point.name
                        .split(/([\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]+(?:\/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]+)*)/u)
                        .map((segment, index) =>
                          index % 2 === 1 ? (
                            <span key={index} lang="ja">{segment}</span>
                          ) : (
                            segment
                          ),
                        )} · {point.jlptLevel}
                    </span>
                    <span>{point.masteryLevel}%</span>
                  </div>
                ))}
              </section>
            ),
        )}
        {error && <p role="alert">Could not sign out. Please try again.</p>}
        <button onClick={signOut} className="secondary">
          <LogOut size={16} />
          Sign out
        </button>
      </div>
    </Dialog>
  );
}
