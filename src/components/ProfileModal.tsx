import type { JLPTLevel } from "@/data/grammarPoints";
import type { GeneratedSentence } from "@/lib/openai";
import { focusReview, type FocusReview } from "@/lib/practice";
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
  focus,
}: {
  stats: UserStats;
  onClose: () => void;
  focus?: {
    current: GeneratedSentence;
    selected: FocusReview | null;
    onChange: (choice: FocusReview | null) => void;
  };
}) {
  const [error, setError] = useState(false);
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
      focus,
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
            {Math.round(stats.averageAccuracy * 100)}% accuracy{" "}
            {stats.totalAttempts > 50 && "(last 50)"}
          </span>
        </div>
        <div className="note">
          <strong>
            {stats.rank} · {stats.rankProgress.masteredPoints} of{" "}
            {stats.rankProgress.totalPoints} concepts mastered
          </strong>
          <p className="mt-1">{stats.rankReason}</p>
        </div>
        {groups.map(
          ({ title, points, focus }) =>
            points.length > 0 && (
              <section key={title}>
                <h3>{title}</h3>
                {points.map((point) => {
                  const label = (
                    <span className="row w-full py-1 text-sm">
                      <span>
                        {point.name} · {point.jlptLevel}
                      </span>
                      <span>{point.masteryLevel}%</span>
                    </span>
                  );
                  if (!focus) return <div key={point.id}>{label}</div>;
                  const choice = focusReview(
                    point,
                    focus.current,
                    stats.totalAttempts,
                  );
                  const selected = focus.selected?.id === point.id;
                  return choice ? (
                    <button
                      key={point.id}
                      type="button"
                      className="choice my-1 flex-wrap"
                      aria-pressed={selected}
                      onClick={() => focus.onChange(selected ? null : choice)}
                    >
                      {label}
                      <span className="link">
                        {selected ? "Selected for next sentence" : "Review next"}
                      </span>
                    </button>
                  ) : (
                    <div key={point.id} className="py-1">
                      {label}
                      <small>
                        No other sentence available in the practice library.
                      </small>
                    </div>
                  );
                })}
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
