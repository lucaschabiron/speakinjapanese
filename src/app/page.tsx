"use client";

import { useState, useEffect, useCallback } from "react";
import AuthModal from "@/components/AuthModal";
import { ModeToggle } from "@/components/theme-toggle";
import { GrammarSelector } from "@/components/GrammarSelector";
import { ProfileModal } from "@/components/ProfileModal";

interface GeneratedSentence {
  text: string;
  language: "ja" | "en";
  grammarPointsUsed: string[];
  difficulty: number;
  expectedTranslations: string[];
  topic?: string;
  hints?: string[];
}

interface TranslationCorrection {
  accuracyScore: number;
  feedback: string;
  correctedVersion?: string;
  grammarFeedback: string[];
  suggestions: string[];
}

export default function Home() {
  const [currentSentence, setCurrentSentence] =
    useState<GeneratedSentence | null>(null);
  const [userTranslation, setUserTranslation] = useState("");
  const [feedback, setFeedback] = useState<TranslationCorrection | null>(null);
  const [translationDirection, setTranslationDirection] = useState<
    "jp-to-en" | "en-to-jp"
  >("jp-to-en");
  const [loading, setLoading] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [selectedGrammarPoints, setSelectedGrammarPoints] = useState<string[]>(
    []
  );
  const [showGrammarSelector, setShowGrammarSelector] = useState(false);
  const [useManualSelection, setUseManualSelection] = useState(false);
  const [rateLimitError, setRateLimitError] = useState<string | null>(null);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [userStats, setUserStats] = useState<{
    level?: number;
    levelInfo?: { progressPercent: number; xpToNextLevel: number };
  } | null>(null);

  const generateNewSentence = useCallback(async () => {
    setLoading(true);
    setShowFeedback(false);
    setFeedback(null);
    setUserTranslation("");
    setRateLimitError(null);
    setCurrentSentence(null); // Clear current sentence to show loading state

    try {
      const response = await fetch("/api/generate-sentence", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          targetGrammarPoints:
            useManualSelection && selectedGrammarPoints.length > 0
              ? selectedGrammarPoints
              : undefined, // Let API use adaptive selection or defaults
          userLevel: 25, // Default beginner level
          translationDirection,
        }),
      });

      if (response.ok) {
        const sentence = await response.json();
        setCurrentSentence(sentence);
      } else if (response.status === 429) {
        const errorData = await response.json();
        setRateLimitError(errorData.message);
      } else {
        console.error("Error generating sentence:", response.statusText);
      }
    } catch (error) {
      console.error("Error generating sentence:", error);
    } finally {
      setLoading(false);
    }
  }, [useManualSelection, selectedGrammarPoints, translationDirection]);

  const submitTranslation = async () => {
    if (!currentSentence || !userTranslation.trim()) return;

    setLoading(true);
    setRateLimitError(null);

    try {
      const response = await fetch("/api/correct-translation", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          originalText: currentSentence.text,
          originalLanguage: currentSentence.language,
          userTranslation: userTranslation.trim(),
          targetLanguage: translationDirection === "jp-to-en" ? "en" : "ja",
          grammarPointsUsed: currentSentence.grammarPointsUsed,
        }),
      });

      if (response.ok) {
        const correction = await response.json();
        setFeedback(correction);
        setShowFeedback(true);
      } else if (response.status === 429) {
        const errorData = await response.json();
        setRateLimitError(errorData.message);
      } else {
        console.error("Error getting feedback:", response.statusText);
      }
    } catch (error) {
      console.error("Error getting feedback:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    generateNewSentence();
    // Check if user is authenticated
    const authToken = document.cookie
      .split("; ")
      .find((row) => row.startsWith("auth-token="));
    setIsAuthenticated(!!authToken);
    if (authToken) {
      fetch("/api/user-stats")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => setUserStats(data))
        .catch(() => setUserStats(null));
    } else {
      setUserStats(null);
    }
  }, [generateNewSentence]);

  const getAccuracyColor = (score: number) => {
    if (score >= 0.8) return "text-green-600";
    if (score >= 0.6) return "text-yellow-600";
    return "text-red-600";
  };

  const getAccuracyLabel = (score: number) => {
    if (score >= 0.9) return "Excellent!";
    if (score >= 0.8) return "Great!";
    if (score >= 0.6) return "Good effort";
    if (score >= 0.4) return "Keep trying";
    return "Needs improvement";
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-gray-900 dark:to-gray-800 flex items-center justify-center p-4">
      <div className="max-w-2xl w-full bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-100 dark:border-gray-700 p-8">
        <div className="mb-8">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              <ModeToggle />
            </div>
            <div className="flex items-center gap-4">
              {isAuthenticated && userStats?.level !== undefined && (
                <div className="hidden sm:flex items-center gap-3 bg-gray-50 dark:bg-gray-700/50 border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2">
                  <div className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    Level {userStats.level}
                  </div>
                  <div className="w-28 h-2 bg-gray-200 dark:bg-gray-600 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-600"
                      style={{
                        width: `${userStats.levelInfo?.progressPercent ?? 0}%`,
                      }}
                    ></div>
                  </div>
                  <div className="text-xs text-gray-500 dark:text-gray-400">
                    {userStats.levelInfo?.xpToNextLevel ?? 0} XP
                  </div>
                </div>
              )}
              {!isAuthenticated ? (
                <button
                  onClick={() => setShowAuthModal(true)}
                  className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Sign In
                </button>
              ) : (
                <button
                  onClick={() => setShowProfileModal(true)}
                  className="flex items-center gap-2 px-4 py-2 text-sm bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300 border border-green-200 dark:border-green-700 rounded-lg hover:bg-green-100 dark:hover:bg-green-900/30 transition-colors"
                >
                  <div className="w-6 h-6 bg-green-100 dark:bg-green-800 rounded-full flex items-center justify-center">
                    <svg
                      className="w-3 h-3 text-green-600 dark:text-green-400"
                      fill="currentColor"
                      viewBox="0 0 20 20"
                    >
                      <path
                        fillRule="evenodd"
                        d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z"
                        clipRule="evenodd"
                      />
                    </svg>
                  </div>
                  Profile
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Grammar Selection Options */}
        <div className="flex justify-center mb-6">
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={useManualSelection}
                onChange={(e) => setUseManualSelection(e.target.checked)}
                className="w-4 h-4"
              />
              Manual grammar selection
            </label>
            {useManualSelection && (
              <GrammarSelector
                selectedGrammarPoints={selectedGrammarPoints}
                onSelectionChange={setSelectedGrammarPoints}
                isOpen={showGrammarSelector}
                onOpenChange={setShowGrammarSelector}
              />
            )}
          </div>
        </div>

        {/* Translation Direction Toggle */}
        <div className="flex justify-center mb-8">
          <div className="bg-gray-50 dark:bg-gray-700 rounded-xl p-1 flex border border-gray-200 dark:border-gray-600">
            <button
              onClick={() => setTranslationDirection("jp-to-en")}
              className={`px-6 py-2 rounded-lg font-medium transition-all ${
                translationDirection === "jp-to-en"
                  ? "bg-white dark:bg-gray-600 text-gray-800 dark:text-white shadow-md border border-gray-200 dark:border-gray-500"
                  : "text-gray-600 dark:text-gray-300 hover:text-gray-800 dark:hover:text-white hover:bg-white/50 dark:hover:bg-gray-600/50"
              }`}
            >
              JP → EN
            </button>
            <button
              onClick={() => setTranslationDirection("en-to-jp")}
              className={`px-6 py-2 rounded-lg font-medium transition-all ${
                translationDirection === "en-to-jp"
                  ? "bg-white dark:bg-gray-600 text-gray-800 dark:text-white shadow-md border border-gray-200 dark:border-gray-500"
                  : "text-gray-600 dark:text-gray-300 hover:text-gray-800 dark:hover:text-white hover:bg-white/50 dark:hover:bg-gray-600/50"
              }`}
            >
              EN → JP
            </button>
          </div>
        </div>

        {/* Rate Limit Error */}
        {rateLimitError && (
          <div className="mb-6 bg-gradient-to-r from-red-50 to-pink-50 dark:from-red-900/20 dark:to-pink-900/20 border border-red-100 dark:border-red-800 rounded-xl p-6">
            <div className="flex items-center gap-3 mb-2">
              <svg
                className="w-5 h-5 text-red-500"
                fill="currentColor"
                viewBox="0 0 20 20"
              >
                <path
                  fillRule="evenodd"
                  d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z"
                  clipRule="evenodd"
                />
              </svg>
              <h3 className="font-medium text-red-800 dark:text-red-200">
                Rate Limit Reached
              </h3>
            </div>
            <p className="text-red-700 dark:text-red-300">{rateLimitError}</p>
            {!isAuthenticated && (
              <button
                onClick={() => setShowAuthModal(true)}
                className="mt-3 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors text-sm font-medium"
              >
                Sign In for Higher Limits
              </button>
            )}
          </div>
        )}

        {/* Current Sentence or Loading State */}
        {!rateLimitError && (
          <div className="mb-8">
            <div className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-900/20 dark:to-indigo-900/20 border border-blue-100 dark:border-blue-800 rounded-xl p-8 transition-all duration-300">
              {currentSentence ? (
                <>
                  <div className="flex items-start justify-between gap-4 mb-3">
                    <p className="text-2xl font-medium text-gray-800 dark:text-gray-200 leading-relaxed flex-1">
                      {currentSentence.text}
                    </p>
                    {currentSentence.topic && (
                      <span className="shrink-0 text-xs px-2 py-1 rounded bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 border border-blue-200 dark:border-blue-700">
                        {currentSentence.topic}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-sm text-gray-600 dark:text-gray-400 font-medium">
                    <span>
                      Translate to{" "}
                      {translationDirection === "jp-to-en"
                        ? "English"
                        : "Japanese"}
                    </span>
                    <span className="text-xs">
                      Difficulty: {currentSentence.difficulty}/10
                    </span>
                  </div>
                  {currentSentence.hints &&
                    currentSentence.hints.length > 0 && (
                      <div className="mt-3 text-left">
                        <p className="text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                          Hints:
                        </p>
                        <ul className="list-disc list-inside text-xs text-gray-700 dark:text-gray-300 space-y-0.5">
                          {currentSentence.hints.slice(0, 3).map((h, i) => (
                            <li key={i}>{h}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                </>
              ) : loading ? (
                <>
                  <div className="flex items-center justify-center mb-3">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                  </div>
                  <p className="text-lg text-gray-600 dark:text-gray-400 font-medium">
                    Generating new sentence...
                  </p>
                </>
              ) : null}
            </div>
          </div>
        )}

        {/* Translation Input */}
        {currentSentence && !showFeedback && !rateLimitError && (
          <div className="mb-6">
            <textarea
              value={userTranslation}
              onChange={(e) => setUserTranslation(e.target.value)}
              placeholder="Enter your translation..."
              className="w-full p-4 border border-gray-200 dark:border-gray-600 rounded-xl resize-none focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-gray-800 dark:text-gray-200 bg-gray-50/50 dark:bg-gray-700/50"
              rows={3}
              disabled={loading}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  submitTranslation();
                }
              }}
            />
            <div className="mt-2 flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
              {currentSentence?.expectedTranslations?.length ? (
                <span>
                  Expected variants:{" "}
                  {currentSentence.expectedTranslations.length}
                </span>
              ) : (
                <span />
              )}
              <span>Cmd/Ctrl + Enter to submit</span>
            </div>
            <div className="flex justify-center mt-4">
              <button
                onClick={submitTranslation}
                disabled={!userTranslation.trim() || loading}
                className="px-8 py-3 bg-blue-600 text-white rounded-xl hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 font-medium shadow-lg hover:shadow-xl"
              >
                {loading ? "Checking..." : "Submit Translation"}
              </button>
            </div>
          </div>
        )}

        {/* Feedback */}
        {showFeedback && feedback && (
          <div className="mb-6 bg-gradient-to-r from-green-50 to-emerald-50 dark:from-green-900/20 dark:to-emerald-900/20 border border-green-100 dark:border-green-800 rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-medium text-gray-800 dark:text-gray-200">
                Feedback
              </h3>
              <div className="flex items-center gap-3">
                <div className="text-xs text-gray-500 dark:text-gray-400">
                  Score
                </div>
                <div className="w-28 h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-green-600"
                    style={{
                      width: `${Math.round(feedback.accuracyScore * 100)}%`,
                    }}
                  />
                </div>
                <div
                  className={`font-bold ${getAccuracyColor(
                    feedback.accuracyScore
                  )}`}
                >
                  {getAccuracyLabel(feedback.accuracyScore)}
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="grid gap-3">
                <div className="text-gray-800 dark:text-gray-200 leading-relaxed">
                  {feedback.feedback}
                </div>
                {feedback.grammarFeedback?.length > 0 && (
                  <div>
                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100 mb-1">
                      Grammar notes
                    </p>
                    <ul className="list-disc list-inside text-sm text-gray-800 dark:text-gray-200 space-y-0.5">
                      {feedback.grammarFeedback.slice(0, 5).map((g, i) => (
                        <li key={i}>{g}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {feedback.correctedVersion && (
                <div>
                  <p className="text-sm font-medium text-gray-900 dark:text-gray-100 mb-1">
                    Suggested improvement
                  </p>
                  <p className="text-green-700 dark:text-green-300 bg-green-50 dark:bg-green-900/30 p-3 rounded border border-green-200 dark:border-green-800">
                    {feedback.correctedVersion}
                  </p>
                </div>
              )}

              {feedback.suggestions.length > 0 && (
                <div>
                  <p className="text-sm font-medium text-gray-900 dark:text-gray-100 mb-2">
                    Actionable tips
                  </p>
                  <ul className="list-disc list-inside space-y-1 text-gray-800 dark:text-gray-200">
                    {feedback.suggestions.map((suggestion, index) => (
                      <li key={index}>{suggestion}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Next Sentence Button */}
        <div className="flex justify-center">
          <button
            onClick={generateNewSentence}
            disabled={loading}
            className="px-8 py-3 bg-gradient-to-r from-gray-800 to-gray-900 text-white rounded-xl hover:from-gray-700 hover:to-gray-800 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 font-medium shadow-lg hover:shadow-xl"
          >
            {loading
              ? "Loading..."
              : showFeedback
              ? "Next Sentence"
              : "New Sentence"}
          </button>
        </div>

        <AuthModal
          isOpen={showAuthModal}
          onClose={() => setShowAuthModal(false)}
        />

        <ProfileModal
          isOpen={showProfileModal}
          onClose={() => setShowProfileModal(false)}
          isAuthenticated={isAuthenticated}
        />
      </div>
    </div>
  );
}
