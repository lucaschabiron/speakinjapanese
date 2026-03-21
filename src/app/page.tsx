"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { toKana } from "wanakana";
import AuthModal from "@/components/AuthModal";
import { ModeToggle } from "@/components/theme-toggle";
import { ProfileModal } from "@/components/ProfileModal";
import { getGrammarPointById } from "@/data/grammarPoints";
import {
  PLACEMENT_ANSWERS_STORAGE_KEY,
  PLACEMENT_STORAGE_KEY,
  defaultPlacement,
  finalizePlacementResult,
  getNextPlacementQuestion,
  readPlacementAnswers,
  readPlacementResult,
  serializePlacementAnswers,
  serializePlacementResult,
  shufflePlacementQuestion,
  updatePlacementEstimate,
  type PlacementAnswerRecord,
  type PlacementQuestion,
  type PlacementResult,
} from "@/lib/placement";

interface GeneratedSentence {
  text: string;
  language: "ja" | "en";
  grammarPointsUsed: string[];
  expectedTranslations: string[];
  topic?: string;
  hints?: string[];
}

interface TranslationCorrection {
  accuracyScore: number;
  meaningScore: number;
  grammarScore: number;
  naturalnessScore: number;
  feedback: string;
  correctedVersion?: string;
  strengths: string[];
  grammarFeedback: string[];
  suggestions: string[];
  progressUpdate?: {
    xpGain: number;
    masteryChanges: Array<{
      id: string;
      name: string;
      delta: number;
      masteryLevel: number;
    }>;
  };
}

export default function Home() {
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const feedbackRef = useRef<HTMLDivElement | null>(null);
  const [currentSentence, setCurrentSentence] =
    useState<GeneratedSentence | null>(null);
  const [prefetchedSentence, setPrefetchedSentence] =
    useState<GeneratedSentence | null>(null);
  const [userTranslation, setUserTranslation] = useState("");
  const [feedback, setFeedback] = useState<TranslationCorrection | null>(null);
  const [previousFeedback, setPreviousFeedback] =
    useState<TranslationCorrection | null>(null);
  const [translationDirection, setTranslationDirection] = useState<
    "jp-to-en" | "en-to-jp"
  >("jp-to-en");
  const [loading, setLoading] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [rateLimitError, setRateLimitError] = useState<string | null>(null);
  const [appError, setAppError] = useState<string | null>(null);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [userStats, setUserStats] = useState<{
    level?: number;
    totalXP?: number;
    totalAttempts?: number;
    placementLevel?: number;
    placementLabel?: string;
    levelInfo?: { progressPercent: number; xpToNextLevel: number };
  } | null>(null);
  const [revealedHintCount, setRevealedHintCount] = useState(0);
  const [progressMessage, setProgressMessage] = useState<string | null>(null);
  const [showStartingPointModal, setShowStartingPointModal] = useState(false);
  const [startingPoint, setStartingPoint] = useState<PlacementResult>(defaultPlacement);
  const [placementQuestion, setPlacementQuestion] =
    useState<PlacementQuestion | null>(null);
  const [placementUsedQuestionIds, setPlacementUsedQuestionIds] = useState<string[]>([]);
  const [placementEstimate, setPlacementEstimate] = useState(defaultPlacement.level);
  const [placementStep, setPlacementStep] = useState(0);
  const [placementAnswers, setPlacementAnswers] = useState<PlacementAnswerRecord[]>([]);
  const [placementRecommended, setPlacementRecommended] = useState<PlacementResult | null>(null);
  const [isComposingJapanese, setIsComposingJapanese] = useState(false);

  const requestSentence = useCallback(async () => {
    const response = await fetch("/api/generate-sentence", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        userLevel: startingPoint.level,
        translationDirection,
      }),
    });

    if (response.ok) {
      return {
        ok: true as const,
        sentence: (await response.json()) as GeneratedSentence,
      };
    }

    if (response.status === 429) {
      const errorData = await response.json();
      return {
        ok: false as const,
        type: "rate-limit" as const,
        message: errorData.message as string,
      };
    }

    const errorData = await response.json().catch(() => null);
    return {
      ok: false as const,
      type: "error" as const,
      message: (errorData?.error as string | undefined) || "Could not generate a sentence.",
    };
  }, [startingPoint.level, translationDirection]);

  const generateNewSentence = useCallback(async () => {
    setShowFeedback(false);
    setFeedback(null);
    setPreviousFeedback(null);
    setUserTranslation("");
    setRateLimitError(null);
    setAppError(null);
    setProgressMessage(null);
    setRevealedHintCount(0);

    if (prefetchedSentence) {
      setCurrentSentence(prefetchedSentence);
      setPrefetchedSentence(null);
      return;
    }

    setLoading(true);
    setCurrentSentence(null);

    try {
      const result = await requestSentence();

      if (result.ok) {
        setCurrentSentence(result.sentence);
      } else if (result.type === "rate-limit") {
        setRateLimitError(result.message);
      } else {
        setAppError(result.message);
      }
    } catch (error) {
      console.error("Error generating sentence:", error);
      setAppError("Could not generate a sentence. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [
    prefetchedSentence,
    requestSentence,
  ]);

  const refreshUserState = useCallback(async () => {
    try {
      const response = await fetch("/api/user-stats", { cache: "no-store" });

      if (!response.ok) {
        setIsAuthenticated(false);
        setUserStats(null);
        return null;
      }

      const stats = await response.json();
      setIsAuthenticated(true);
      setUserStats(stats);
      return stats;
    } catch {
      setIsAuthenticated(false);
      setUserStats(null);
      return null;
    }
  }, []);

  const submitTranslation = useCallback(async () => {
    if (!currentSentence || !userTranslation.trim()) return;

    setLoading(true);
    setRateLimitError(null);
    setAppError(null);
    setProgressMessage(null);

    try {
      const previousStats = userStats;
      const priorFeedback = feedback;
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
          expectedTranslations: currentSentence.expectedTranslations,
        }),
      });

      if (response.ok) {
        const correction = await response.json();
        setPreviousFeedback(priorFeedback);
        setFeedback(correction);
        setShowFeedback(true);

        if (isAuthenticated) {
          const latestStats = await refreshUserState();

          if (previousStats && latestStats) {
            const previousXP = previousStats.totalXP ?? 0;
            const previousAttempts = previousStats.totalAttempts ?? 0;

            const xpGain = (latestStats.totalXP ?? 0) - previousXP;
            const attemptGain =
              (latestStats.totalAttempts ?? 0) - previousAttempts;

            const topMasteryChange = correction.progressUpdate?.masteryChanges?.[0];

            if (xpGain > 0) {
              setProgressMessage(
                `+${xpGain} XP${
                  topMasteryChange
                    ? ` - ${topMasteryChange.name} ${
                        topMasteryChange.delta > 0 ? `+${topMasteryChange.delta}` : topMasteryChange.delta
                      } mastery`
                    : attemptGain > 0
                      ? " - progress saved"
                      : ""
                }`
              );
            } else if (attemptGain > 0) {
              setProgressMessage("Progress saved");
            }
          }
        }
      } else if (response.status === 429) {
        const errorData = await response.json();
        setRateLimitError(errorData.message);
      } else {
        const errorData = await response.json().catch(() => null);
        setAppError(errorData?.error || "Could not evaluate your translation.");
      }
    } catch (error) {
      console.error("Error getting feedback:", error);
      setAppError("Could not evaluate your translation. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [
    currentSentence,
    feedback,
    isAuthenticated,
    refreshUserState,
    translationDirection,
    userStats,
    userTranslation,
  ]);

  useEffect(() => {
    void generateNewSentence();
  }, [generateNewSentence]);

  useEffect(() => {
    void refreshUserState();
  }, [refreshUserState]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const saved = window.localStorage.getItem(PLACEMENT_STORAGE_KEY);
    if (!saved) return;

    setStartingPoint(readPlacementResult(saved));
  }, []);

  useEffect(() => {
    setPrefetchedSentence(null);
  }, [startingPoint.level, translationDirection]);

  useEffect(() => {
    if (!isAuthenticated || !userStats || typeof window === "undefined") return;

    if ((userStats.totalAttempts ?? 0) > 0) return;

    const accountAlreadyConfigured =
      (userStats.placementLevel ?? defaultPlacement.level) !==
        defaultPlacement.level ||
      (userStats.placementLabel ?? defaultPlacement.label) !==
        defaultPlacement.label;

    if (accountAlreadyConfigured) return;

    const saved = window.localStorage.getItem(PLACEMENT_STORAGE_KEY);
    if (!saved) return;

    const selected = readPlacementResult(saved);
    const savedAnswers = readPlacementAnswers(
      window.localStorage.getItem(PLACEMENT_ANSWERS_STORAGE_KEY)
    );

    if (savedAnswers.length === 0) return;

    const alreadySaved =
      userStats.placementLevel === selected.level &&
      userStats.placementLabel === selected.label;

    if (alreadySaved) return;

    const syncPlacement = async () => {
      try {
        const response = await fetch("/api/user/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            placementLevel: selected.level,
            placementLabel: selected.label,
            placementAnswers: savedAnswers,
          }),
        });

        if (response.ok) {
          await refreshUserState();
          setProgressMessage("Placement saved to your account.");
          window.localStorage.removeItem(PLACEMENT_ANSWERS_STORAGE_KEY);
        }
      } catch (error) {
        console.error("Error syncing placement:", error);
      }
    };

    void syncPlacement();
  }, [isAuthenticated, refreshUserState, userStats]);

  useEffect(() => {
    if (!showFeedback || !feedbackRef.current || typeof window === "undefined") {
      return;
    }

    if (window.innerWidth >= 640) return;

    feedbackRef.current.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }, [showFeedback, feedback]);

  useEffect(() => {
    if (!showFeedback || rateLimitError || appError || prefetchedSentence) return;

    let cancelled = false;

    const prefetchNextSentence = async () => {
      try {
        const result = await requestSentence();

        if (!cancelled && result.ok) {
          setPrefetchedSentence(result.sentence);
        }
      } catch (error) {
        console.error("Error prefetching sentence:", error);
      }
    };

    void prefetchNextSentence();

    return () => {
      cancelled = true;
    };
  }, [appError, prefetchedSentence, rateLimitError, requestSentence, showFeedback]);

  useEffect(() => {
    if (!currentSentence || showFeedback || typeof window === "undefined") return;

    inputRef.current?.focus();
  }, [currentSentence, showFeedback]);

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

  const scoreBreakdown = feedback
    ? [
        { label: "Meaning", value: feedback.meaningScore },
        { label: "Grammar", value: feedback.grammarScore },
        { label: "Naturalness", value: feedback.naturalnessScore },
      ]
    : [];

  const retryComparison =
    feedback && previousFeedback
      ? [
          {
            label: "Overall",
            delta: Math.round(
              (feedback.accuracyScore - previousFeedback.accuracyScore) * 100
            ),
          },
          {
            label: "Meaning",
            delta: Math.round(
              (feedback.meaningScore - previousFeedback.meaningScore) * 100
            ),
          },
          {
            label: "Grammar",
            delta: Math.round(
              (feedback.grammarScore - previousFeedback.grammarScore) * 100
            ),
          },
          {
            label: "Naturalness",
            delta: Math.round(
              (feedback.naturalnessScore - previousFeedback.naturalnessScore) * 100
            ),
          },
        ]
      : [];
  const positiveRetryChanges = retryComparison.filter((item) => item.delta > 0);
  const negativeRetryChanges = retryComparison.filter((item) => item.delta < 0);

  const canResubmit = !showFeedback || !feedback || feedback.accuracyScore < 0.95;

  const jumpToAnswerBox = () => {
    inputRef.current?.focus();

    if (typeof window !== "undefined" && inputRef.current) {
      inputRef.current.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  };

  const startFreshRep = useCallback(() => {
    void generateNewSentence();
  }, [generateNewSentence]);

  const handleTranslationChange = (value: string) => {
    if (translationDirection === "en-to-jp" && !isComposingJapanese) {
      setUserTranslation(toKana(value, { IMEMode: true }));
      return;
    }

    setUserTranslation(value);
  };

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTypingTarget =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target?.isContentEditable;

      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
        if (!loading && currentSentence && !rateLimitError && canResubmit && userTranslation.trim()) {
          event.preventDefault();
          void submitTranslation();
        }
        return;
      }

      if (isTypingTarget || event.metaKey || event.ctrlKey || event.altKey) return;

      if ((event.key === "n" || event.key === "N") && showFeedback) {
        event.preventDefault();
        startFreshRep();
        return;
      }

      if ((event.key === "r" || event.key === "R") && currentSentence && !rateLimitError && canResubmit) {
        event.preventDefault();
        jumpToAnswerBox();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    canResubmit,
    currentSentence,
    loading,
    rateLimitError,
    showFeedback,
    startFreshRep,
    submitTranslation,
    userTranslation,
  ]);

  const saveStartingPoint = (selected: PlacementResult) => {
    setStartingPoint(selected);

    if (typeof window !== "undefined") {
      window.localStorage.setItem(
        PLACEMENT_STORAGE_KEY,
        serializePlacementResult(selected)
      );
    }

    setShowStartingPointModal(false);
    setProgressMessage(`Placement set: ${selected.label}`);
    void generateNewSentence();
  };

  const openPlacementTest = () => {
    const firstQuestion = getNextPlacementQuestion(defaultPlacement.level, []);
    setPlacementEstimate(defaultPlacement.level);
    setPlacementStep(0);
    setPlacementUsedQuestionIds([]);
    setPlacementAnswers([]);
    setPlacementQuestion(shufflePlacementQuestion(firstQuestion));
    setPlacementRecommended(null);
    setShowStartingPointModal(true);
  };

  const submitPlacementAnswer = (choiceId: string) => {
    if (!placementQuestion) return;

    const choice = placementQuestion.choices.find((item) => item.id === choiceId);
    if (!choice) return;

    const nextEstimate = updatePlacementEstimate(
      placementEstimate,
      placementQuestion.difficulty,
      choice.isCorrect
    );
    const nextUsedIds = [...placementUsedQuestionIds, placementQuestion.id];
    const nextAnswers = [
      ...placementAnswers,
      {
        questionId: placementQuestion.id,
        difficulty: placementQuestion.difficulty,
        isCorrect: choice.isCorrect,
      },
    ];
    const nextStep = placementStep + 1;

    if (nextStep >= 15) {
      const recommended = finalizePlacementResult(nextAnswers, nextEstimate);

      if (typeof window !== "undefined") {
        window.localStorage.setItem(
          PLACEMENT_ANSWERS_STORAGE_KEY,
          serializePlacementAnswers(nextAnswers)
        );
      }

      setPlacementEstimate(nextEstimate);
      setPlacementStep(nextStep);
      setPlacementRecommended(recommended);
      setPlacementQuestion(null);
      setPlacementUsedQuestionIds(nextUsedIds);
      setPlacementAnswers(nextAnswers);
      return;
    }

    const nextQuestion = getNextPlacementQuestion(
      nextEstimate,
      nextUsedIds,
      choice.isCorrect,
      placementQuestion.id
    );

    if (!nextQuestion) {
      const recommended = finalizePlacementResult(nextAnswers, nextEstimate);

      if (typeof window !== "undefined") {
        window.localStorage.setItem(
          PLACEMENT_ANSWERS_STORAGE_KEY,
          serializePlacementAnswers(nextAnswers)
        );
      }

      setPlacementRecommended(recommended);
      setPlacementQuestion(null);
      setPlacementEstimate(nextEstimate);
      setPlacementStep(nextStep);
      setPlacementUsedQuestionIds(nextUsedIds);
      setPlacementAnswers(nextAnswers);
      return;
    }

    setPlacementEstimate(nextEstimate);
    setPlacementStep(nextStep);
    setPlacementQuestion(shufflePlacementQuestion(nextQuestion));
    setPlacementUsedQuestionIds(nextUsedIds);
    setPlacementAnswers(nextAnswers);
  };

  const visibleHints = currentSentence?.hints?.slice(0, revealedHintCount) ?? [];
  const hiddenHintCount = Math.max(
    0,
    (currentSentence?.hints?.length ?? 0) - visibleHints.length
  );
  const revealedGrammarPoints =
    currentSentence?.grammarPointsUsed
      .map((id) => getGrammarPointById(id))
      .filter(
        (
          point
        ): point is NonNullable<ReturnType<typeof getGrammarPointById>> =>
          Boolean(point)
      ) ?? [];
  const canShowPlacementCta =
    !isAuthenticated ||
    ((userStats?.totalAttempts ?? 0) === 0 &&
      (userStats?.placementLevel ?? defaultPlacement.level) === defaultPlacement.level &&
      (userStats?.placementLabel ?? defaultPlacement.label) === defaultPlacement.label);
  const placementStatusText = !isAuthenticated
    ? startingPoint.level === defaultPlacement.level
      ? "Take a quick placement test so the app starts closer to your level."
      : `Placement selected: ${startingPoint.label}. This will be saved when you create an account.`
    : "New here? Take the quick placement test so practice starts closer to what you already know.";

  return (
    <div className="min-h-screen bg-gradient-to-br from-rose-50 via-pink-50 to-fuchsia-100 dark:from-gray-900 dark:via-rose-950/30 dark:to-gray-800 flex items-start justify-center px-4 py-4 sm:py-8">
      <div className={`w-full max-w-3xl rounded-2xl border border-gray-100 bg-white p-5 shadow-lg dark:border-gray-700 dark:bg-gray-800 sm:p-8 ${showFeedback ? "pb-28 sm:pb-8" : ""}`}>
        <div className="mb-6 sm:mb-7">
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
                        className="h-full bg-rose-500"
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
                  className="px-4 py-2 text-sm bg-rose-500 text-white rounded-lg hover:bg-rose-600 transition-colors"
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
        <div className="mb-5 space-y-2.5 sm:mb-6">
          {canShowPlacementCta && (
            <>
              <div className="flex justify-center">
                <button
                  onClick={openPlacementTest}
                  className="rounded-full border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-200 dark:hover:bg-rose-900/40"
                >
                  I already know some Japanese
                </button>
              </div>

              <div className="text-center text-sm text-gray-500 dark:text-gray-400">
                {placementStatusText}
              </div>
            </>
          )}

        </div>

        {/* Translation Direction Toggle */}
        <div className="mb-6 flex justify-center sm:mb-7">
          <div className="flex border border-gray-200 bg-gray-50 p-1 dark:border-gray-600 dark:bg-gray-700 rounded-xl">
            <button
              onClick={() => setTranslationDirection("jp-to-en")}
              className={`rounded-lg px-5 py-2 text-sm font-medium transition-all sm:px-6 ${
                translationDirection === "jp-to-en"
                  ? "bg-white dark:bg-gray-600 text-gray-800 dark:text-white shadow-md border border-gray-200 dark:border-gray-500"
                  : "text-gray-600 dark:text-gray-300 hover:text-gray-800 dark:hover:text-white hover:bg-white/50 dark:hover:bg-gray-600/50"
              }`}
            >
              JP → EN
            </button>
            <button
              onClick={() => setTranslationDirection("en-to-jp")}
              className={`rounded-lg px-5 py-2 text-sm font-medium transition-all sm:px-6 ${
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

        {appError && !rateLimitError && (
          <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
            <div className="font-medium">
              {appError.includes("AI")
                ? "AI temporarily unavailable"
                : "Something went wrong"}
            </div>
            <div className="mt-1 text-sm">{appError}</div>
          </div>
        )}

        {progressMessage && !appError && !rateLimitError && (
          <div className="mb-6 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-green-800 dark:border-green-800 dark:bg-green-950/30 dark:text-green-200">
            {progressMessage}
          </div>
        )}

        {/* Current Sentence or Loading State */}
        {!rateLimitError && (
          <div className="mb-6 sm:mb-7">
            <div className="rounded-xl border border-rose-100 bg-gradient-to-r from-rose-50 to-pink-50 p-5 transition-all duration-300 dark:border-rose-800 dark:from-rose-950/20 dark:to-pink-950/20 sm:p-7">
              {currentSentence ? (
                <>
                  <div className="mb-2">
                    <p className="text-[2rem] font-medium leading-[1.28] text-gray-800 dark:text-gray-200 text-center sm:text-left sm:text-[2.35rem]">
                      {currentSentence.text}
                    </p>
                  </div>
                  <div className="text-center text-sm font-medium text-gray-600 dark:text-gray-400 sm:text-left">
                    Translate into{" "}
                    {translationDirection === "jp-to-en"
                      ? "English"
                      : "Japanese"}
                  </div>
                  {currentSentence.hints && currentSentence.hints.length > 0 && (
                    <div className="mt-4 text-left">
                      {visibleHints.length > 0 && (
                        <ul className="list-disc list-inside text-xs text-gray-700 dark:text-gray-300 space-y-0.5 mb-2">
                          {visibleHints.map((hint, index) => (
                            <li key={index}>{hint}</li>
                          ))}
                        </ul>
                      )}
                      {hiddenHintCount > 0 && !showFeedback && (
                        <button
                          onClick={() =>
                            setRevealedHintCount((count) =>
                              Math.min(
                                count + 1,
                                currentSentence.hints?.length ?? count + 1
                              )
                            )
                          }
                           className="text-xs font-medium text-rose-700 hover:text-rose-800 dark:text-rose-300 dark:hover:text-rose-200"
                        >
                          Reveal {visibleHints.length === 0 ? "a hint" : "another hint"}
                        </button>
                      )}
                    </div>
                  )}
                </>
              ) : loading ? (
                <>
                  <div className="flex items-center justify-center mb-3">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-rose-500"></div>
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
        {currentSentence && !rateLimitError && canResubmit && (
          <div className="mb-6">
            {translationDirection === "en-to-jp" && (
              <div className="mb-3 rounded-xl border border-rose-100 bg-rose-50/80 px-4 py-3 text-sm dark:border-rose-900 dark:bg-rose-950/20">
                <div className="flex flex-wrap gap-2">
                  {[
                    "Romaji -> kana live",
                    "Kana-only is okay",
                    "Kanji is optional",
                    "Natural variation accepted",
                  ].map((item) => (
                    <span
                      key={item}
                      className="rounded-full border border-rose-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-900/30 dark:text-rose-200"
                    >
                      {item}
                    </span>
                  ))}
                </div>
                <p className="mt-3 leading-relaxed text-rose-900 dark:text-rose-100">
                  There is not just one perfect answer. Aim for a natural Japanese translation that captures the meaning.
                </p>
              </div>
            )}
            <textarea
              ref={inputRef}
              value={userTranslation}
              onChange={(e) => handleTranslationChange(e.target.value)}
              onCompositionStart={() => setIsComposingJapanese(true)}
              onCompositionEnd={(e) => {
                setIsComposingJapanese(false);
                handleTranslationChange(e.currentTarget.value);
              }}
              placeholder={
                showFeedback
                  ? "Revise your translation and submit again..."
                  : translationDirection === "en-to-jp"
                    ? "Type in romaji, kana, or kanji..."
                    : "Enter your translation..."
              }
              className="w-full rounded-xl border border-rose-200/60 bg-white/70 px-5 py-4 text-lg leading-relaxed text-gray-800 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-rose-400 dark:border-gray-600 dark:bg-gray-700/50 dark:text-gray-200"
              rows={4}
              disabled={loading}
            />
            <div className="mt-2 flex flex-col gap-1.5 text-xs text-gray-500 dark:text-gray-400 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
              <span className="max-w-2xl leading-relaxed">
                {translationDirection === "en-to-jp"
                  ? "Type in romaji for live kana conversion, or use your Japanese IME. Kana and kanji are both okay. Small wording differences are accepted when the Japanese is natural."
                  : "Multiple phrasings accepted."}
              </span>
              <span className="shrink-0">Cmd/Ctrl + Enter to submit</span>
            </div>
            {showFeedback && canResubmit && (
              <div className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                Update your answer to apply the feedback, or move on to a new sentence.
              </div>
            )}
            <div className="mt-4 flex justify-center">
              <button
                onClick={submitTranslation}
                disabled={!userTranslation.trim() || loading}
                className="rounded-xl bg-rose-500 px-6 py-3 text-base font-medium text-white shadow-lg transition-all duration-200 hover:bg-rose-600 hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-50 sm:px-8"
              >
                {loading
                  ? "Checking..."
                  : showFeedback
                    ? "Check Revision"
                    : "Check Answer"}
              </button>
            </div>
            <div className="mt-2 text-center text-xs text-gray-500 dark:text-gray-400">
              Shortcuts: <span className="font-medium">R</span> focus answer, <span className="font-medium">Cmd/Ctrl + Enter</span> check answer
            </div>
          </div>
        )}

        {/* Feedback */}
        {showFeedback && feedback && (
          <div
            ref={feedbackRef}
            className="mb-6 bg-gradient-to-r from-green-50 to-emerald-50 dark:from-green-900/20 dark:to-emerald-900/20 border border-green-100 dark:border-green-800 rounded-xl p-6"
          >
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

            <div className="mb-4 grid gap-2 sm:hidden">
              {canResubmit && (
                <button
                  onClick={jumpToAnswerBox}
                  className="w-full rounded-xl border border-green-200 bg-white px-4 py-3 text-sm font-medium text-green-800 transition-colors hover:bg-green-50 dark:border-green-800 dark:bg-gray-900/30 dark:text-green-200 dark:hover:bg-gray-900/50"
                >
                  Revise your answer
                </button>
              )}
              <button
                onClick={generateNewSentence}
                disabled={loading}
                className="w-full rounded-xl bg-gray-900 px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed dark:bg-gray-100 dark:text-gray-900 dark:hover:bg-white"
              >
                Keep going with a new sentence
              </button>
            </div>

            <div className="space-y-4">
              {retryComparison.length > 0 && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 dark:border-emerald-900 dark:bg-emerald-950/20">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-emerald-900 dark:text-emerald-100">
                        Compared with your previous try
                      </p>
                      <p className="text-xs text-emerald-800/80 dark:text-emerald-200/80">
                        {positiveRetryChanges.length > 0
                          ? `Improved: ${positiveRetryChanges
                              .map((item) => `${item.label} +${item.delta}`)
                              .join(", ")}`
                          : "No improvement yet - keep refining your answer."}
                      </p>
                    </div>
                    {negativeRetryChanges.length > 0 && (
                      <div className="text-right text-xs text-amber-700 dark:text-amber-300">
                        {negativeRetryChanges
                          .map((item) => `${item.label} ${item.delta}`)
                          .join(", ")}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {feedback.progressUpdate && feedback.progressUpdate.masteryChanges.length > 0 && (
                <div className="rounded-xl border border-pink-200 bg-pink-50/80 p-4 dark:border-pink-900 dark:bg-pink-950/20">
                  <p className="text-sm font-medium text-pink-900 dark:text-pink-100">
                    Progress from this answer
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {feedback.progressUpdate.masteryChanges.map((change) => (
                      <span
                        key={change.id}
                        className="rounded-full border border-pink-200 bg-white px-3 py-1 text-xs font-medium text-pink-700 dark:border-pink-800 dark:bg-pink-900/30 dark:text-pink-200"
                      >
                        {change.name} {change.delta > 0 ? `+${change.delta}` : change.delta}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {scoreBreakdown.length > 0 && (
                <div className="grid gap-3 sm:grid-cols-3">
                  {scoreBreakdown.map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-green-100 bg-white/70 p-3 dark:border-green-900 dark:bg-gray-900/20"
                    >
                      <div className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                        {item.label}
                      </div>
                      <div className="mt-2 flex items-center gap-3">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
                          <div
                            className="h-full bg-green-600"
                            style={{ width: `${Math.round(item.value * 100)}%` }}
                          />
                        </div>
                        <div className="w-10 text-right text-sm font-semibold text-gray-800 dark:text-gray-200">
                          {Math.round(item.value * 100)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid gap-3">
                <div className="text-gray-800 dark:text-gray-200 leading-relaxed">
                  {feedback.feedback}
                </div>
                {feedback.strengths.length > 0 && (
                  <div>
                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100 mb-1">
                      What you got right
                    </p>
                    <ul className="list-disc list-inside text-sm text-gray-800 dark:text-gray-200 space-y-0.5">
                      {feedback.strengths.map((strength, index) => (
                        <li key={index}>{strength}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {revealedGrammarPoints.length > 0 && (
                  <div>
                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100 mb-1">
                      Grammar focus
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {revealedGrammarPoints.map((point) => (
                        <span
                          key={point.id}
                          className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
                        >
                          {point.name}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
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
                    One natural option
                  </p>
                  <p className="text-green-700 dark:text-green-300 bg-green-50 dark:bg-green-900/30 p-3 rounded border border-green-200 dark:border-green-800">
                    {feedback.correctedVersion}
                  </p>
                </div>
              )}

              {feedback.suggestions.length > 0 && (
                <div>
                  <p className="text-sm font-medium text-gray-900 dark:text-gray-100 mb-2">
                    Next things to watch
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
        {showFeedback && (
          <div className="flex flex-col items-center gap-2">
            <button
              onClick={generateNewSentence}
              disabled={loading}
              className="rounded-xl bg-gradient-to-r from-gray-800 to-gray-900 px-6 py-3 text-base font-medium text-white shadow-lg transition-all duration-200 hover:from-gray-700 hover:to-gray-800 hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-50 sm:px-8"
            >
              {loading ? "Loading..." : "Next Sentence"}
            </button>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Take another rep with a fresh sentence when you are ready.
            </p>
          </div>
        )}

        {showFeedback && (
          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-gray-200 bg-white/95 p-3 shadow-[0_-8px_24px_rgba(15,23,42,0.12)] backdrop-blur sm:hidden dark:border-gray-700 dark:bg-gray-900/95">
            <div className="mx-auto flex max-w-2xl gap-3">
              {canResubmit && (
                <button
                  onClick={jumpToAnswerBox}
                  className="flex-1 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200 dark:hover:bg-rose-950/60"
                >
                  Revise answer
                </button>
              )}
              <button
                onClick={generateNewSentence}
                disabled={loading}
                className="flex-1 rounded-xl bg-gray-900 px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed dark:bg-gray-100 dark:text-gray-900 dark:hover:bg-white"
              >
                Keep going
              </button>
            </div>
          </div>
        )}

        <AuthModal
          isOpen={showAuthModal}
          onClose={() => setShowAuthModal(false)}
        />

        <ProfileModal
          isOpen={showProfileModal}
          onClose={() => setShowProfileModal(false)}
          isAuthenticated={isAuthenticated}
          onOpenPlacementTest={openPlacementTest}
        />

        {showStartingPointModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
            <div className="w-full max-w-xl rounded-2xl border border-gray-200 bg-white p-6 shadow-2xl dark:border-gray-700 dark:bg-gray-800">
              <div className="mb-5 flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
                    Quick placement test
                  </h2>
                  <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
                    Answer a few quick questions and we will start practice closer to what you already know.
                  </p>
                </div>
                <button
                  onClick={() => setShowStartingPointModal(false)}
                  className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-700 dark:hover:text-gray-200"
                >
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {placementRecommended ? (
                <div className="space-y-4">
                    <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-800 dark:bg-rose-950/30">
                      <div className="text-sm font-medium text-rose-700 dark:text-rose-200">
                      Recommended starting point
                    </div>
                    <div className="mt-1 text-xl font-semibold text-gray-900 dark:text-gray-100">
                      {placementRecommended.label}
                    </div>
                    <div className="mt-2 text-sm text-gray-600 dark:text-gray-400">
                      Estimated placement level: {placementRecommended.level}/100
                    </div>
                  </div>

                  <div className="flex justify-end gap-3">
                    <button
                      onClick={openPlacementTest}
                      className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
                    >
                      Retake test
                    </button>
                    <button
                      onClick={() => saveStartingPoint(placementRecommended)}
                        className="rounded-xl bg-rose-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-rose-600"
                    >
                      Use this starting point
                    </button>
                  </div>
                </div>
              ) : placementQuestion ? (
                <div className="space-y-4">
                  <div className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    Question {placementStep + 1} of 15
                  </div>
                  <div className="text-lg font-medium text-gray-900 dark:text-gray-100">
                    {placementQuestion.prompt}
                  </div>
                  <div className="text-xs text-gray-500 dark:text-gray-400">
                    Testing: {placementQuestion.grammarFocus}
                  </div>
                  <div className="space-y-3">
                    {placementQuestion.choices.map((choice) => (
                      <button
                        key={choice.id}
                        onClick={() => submitPlacementAnswer(choice.id)}
                        className="w-full rounded-xl border border-gray-200 bg-white p-4 text-left text-sm text-gray-800 transition-colors hover:border-rose-200 hover:bg-rose-50/40 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:hover:border-gray-600 dark:hover:bg-gray-700"
                      >
                        {choice.text}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm text-gray-600 dark:border-gray-700 dark:bg-gray-900/40 dark:text-gray-300">
                    We will ask a few quick multiple-choice questions and recommend a better starting point than the default beginner path.
                  </div>
                  <div className="flex justify-end">
                    <button
                      onClick={openPlacementTest}
                        className="rounded-xl bg-rose-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-rose-600"
                    >
                      Start test
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
