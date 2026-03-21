"use client";

import { useState, useEffect } from "react";
import { X, User, TrendingUp, TrendingDown, LogOut, Award } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getPlacementLabel } from "@/lib/placement";

interface UserStats {
  totalAttempts: number;
  averageAccuracy: number;
  strongGrammarPoints: Array<{
    name: string;
    accuracy: number;
    attempts: number;
  }>;
  weakGrammarPoints: Array<{
    name: string;
    accuracy: number;
    attempts: number;
  }>;
  totalXP: number;
  level: number;
  placementLevel?: number;
  placementLabel?: string;
  levelInfo?: {
    level: number;
    currentLevelXP: number;
    nextLevelXP: number;
    progressPercent: number;
    xpToNextLevel: number;
  };
}

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  isAuthenticated: boolean;
}

export function ProfileModal({
  isOpen,
  onClose,
  isAuthenticated,
}: ProfileModalProps) {
  const [userStats, setUserStats] = useState<UserStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [savingPlacement, setSavingPlacement] = useState(false);
  const [placementDraft, setPlacementDraft] = useState(25);

  useEffect(() => {
    if (isOpen && isAuthenticated) {
      fetchUserStats();
    }
  }, [isOpen, isAuthenticated]);

  const fetchUserStats = async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/user-stats");
      if (response.ok) {
        const stats = await response.json();
        setUserStats(stats);
        setPlacementDraft(stats.placementLevel ?? 25);
      }
    } catch (error) {
      console.error("Error fetching user stats:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      const response = await fetch("/api/auth/signout", { method: "POST" });
      if (response.ok) {
        window.location.reload();
      }
    } catch (error) {
      console.error("Error signing out:", error);
    }
  };

  const updatePlacement = async (placementLevel: number) => {
    setSavingPlacement(true);
    try {
      const response = await fetch("/api/user/profile", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          placementLevel,
          placementLabel: getPlacementLabel(placementLevel),
        }),
      });

      if (response.ok) {
        await fetchUserStats();
      }
    } catch (error) {
      console.error("Error updating placement:", error);
    } finally {
      setSavingPlacement(false);
    }
  };

  const progressPercent =
    userStats?.levelInfo?.progressPercent ?? (userStats?.totalXP ?? 0) % 100;

  if (!isOpen) return null;

  if (!isAuthenticated) {
    return (
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-md">
          <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-700">
            <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200">
              Profile
            </h3>
            <button
              onClick={onClose}
              className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
            >
              <X className="w-5 h-5 text-gray-500 dark:text-gray-400" />
            </button>
          </div>
          <div className="p-6 text-center">
            <User className="w-16 h-16 mx-auto text-gray-400 mb-4" />
            <p className="text-gray-600 dark:text-gray-400 mb-4">
              Sign in to view your learning progress and statistics.
            </p>
            <Button
              onClick={onClose}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              Sign In to Continue
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-2xl max-h-[80vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-700">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-100 dark:bg-blue-900/30 rounded-full flex items-center justify-center">
              <User className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            </div>
            <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200">
              Your Profile
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-gray-500 dark:text-gray-400" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6 overflow-y-auto max-h-[60vh]">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
          ) : userStats ? (
            <>
              {/* XP and Level */}
              <div className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-900/20 dark:to-indigo-900/20 rounded-xl p-6 border border-blue-100 dark:border-blue-800">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Award className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                    <h4 className="font-semibold text-gray-800 dark:text-gray-200">
                      Level & Experience
                    </h4>
                  </div>
                  <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">
                    Level {userStats.level}
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600 dark:text-gray-400">
                      Total XP
                    </span>
                    <span className="font-medium text-gray-800 dark:text-gray-200">
                      {userStats.totalXP}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600 dark:text-gray-400">
                      XP to next level
                    </span>
                    <span className="font-medium text-gray-800 dark:text-gray-200">
                      {userStats.levelInfo?.xpToNextLevel ?? 0}
                    </span>
                  </div>
                  <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                    <div
                      className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                      style={{ width: `${progressPercent}%` }}
                    ></div>
                  </div>
                </div>
              </div>

              {/* Statistics Overview */}
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-gray-50 dark:bg-gray-700/50 rounded-lg p-4">
                  <div className="text-2xl font-bold text-gray-800 dark:text-gray-200">
                    {userStats.totalAttempts}
                  </div>
                  <div className="text-sm text-gray-600 dark:text-gray-400">
                    Total Attempts
                  </div>
                </div>
                <div className="bg-gray-50 dark:bg-gray-700/50 rounded-lg p-4">
                  <div className="text-2xl font-bold text-gray-800 dark:text-gray-200">
                    {Math.round(userStats.averageAccuracy * 100)}%
                  </div>
                  <div className="text-sm text-gray-600 dark:text-gray-400">
                    Average Accuracy
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h4 className="font-semibold text-gray-800 dark:text-gray-200">
                      Starting Point
                    </h4>
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                      Adjust where sentence selection starts when you are still ramping up your account.
                    </p>
                  </div>
                  {savingPlacement && (
                    <div className="text-xs text-gray-500 dark:text-gray-400">
                      Saving...
                    </div>
                  )}
                </div>
                <div className="grid gap-2">
                  <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
                    <div className="mb-3 flex items-center justify-between text-sm">
                      <span className="text-gray-600 dark:text-gray-400">Placement level</span>
                      <span className="font-medium text-gray-800 dark:text-gray-200">
                        {placementDraft}/100 - {getPlacementLabel(placementDraft)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={90}
                      step={1}
                      value={placementDraft}
                      onChange={(event) => setPlacementDraft(Number(event.target.value))}
                      className="w-full"
                      disabled={savingPlacement}
                    />
                    <div className="mt-3 flex justify-end">
                      <button
                        onClick={() => updatePlacement(placementDraft)}
                        disabled={savingPlacement || placementDraft === (userStats?.placementLevel ?? 25)}
                        className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        Save placement
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Strong Points */}
              {userStats.strongGrammarPoints.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="w-5 h-5 text-green-600 dark:text-green-400" />
                    <h4 className="font-semibold text-gray-800 dark:text-gray-200">
                      Strong Points
                    </h4>
                  </div>
                  <div className="space-y-2">
                    {userStats.strongGrammarPoints
                      .slice(0, 3)
                      .map((point, index) => (
                        <div
                          key={index}
                          className="flex items-center justify-between bg-green-50 dark:bg-green-900/20 rounded-lg p-3 border border-green-100 dark:border-green-800"
                        >
                          <span className="font-medium text-gray-800 dark:text-gray-200">
                            {point.name}
                          </span>
                          <div className="text-right">
                            <div className="text-sm font-medium text-green-600 dark:text-green-400">
                              {Math.round(point.accuracy * 100)}%
                            </div>
                            <div className="text-xs text-gray-500 dark:text-gray-400">
                              {point.attempts} attempts
                            </div>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* Weak Points */}
              {userStats.weakGrammarPoints.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <TrendingDown className="w-5 h-5 text-orange-600 dark:text-orange-400" />
                    <h4 className="font-semibold text-gray-800 dark:text-gray-200">
                      Areas for Improvement
                    </h4>
                  </div>
                  <div className="space-y-2">
                    {userStats.weakGrammarPoints
                      .slice(0, 3)
                      .map((point, index) => (
                        <div
                          key={index}
                          className="flex items-center justify-between bg-orange-50 dark:bg-orange-900/20 rounded-lg p-3 border border-orange-100 dark:border-orange-800"
                        >
                          <span className="font-medium text-gray-800 dark:text-gray-200">
                            {point.name}
                          </span>
                          <div className="text-right">
                            <div className="text-sm font-medium text-orange-600 dark:text-orange-400">
                              {Math.round(point.accuracy * 100)}%
                            </div>
                            <div className="text-xs text-gray-500 dark:text-gray-400">
                              {point.attempts} attempts
                            </div>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="text-center py-8">
              <p className="text-gray-600 dark:text-gray-400">
                No practice data available yet. Start practicing to see your
                progress!
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-between items-center p-6 border-t border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-700/50">
          <Button
            variant="outline"
            onClick={onClose}
            className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 transition-all duration-200 text-gray-700 dark:text-gray-300"
          >
            Close
          </Button>
          <Button
            variant="outline"
            onClick={handleSignOut}
            className="bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-900/30 transition-all duration-200 text-red-700 dark:text-red-300 flex items-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </Button>
        </div>
      </div>
    </div>
  );
}
