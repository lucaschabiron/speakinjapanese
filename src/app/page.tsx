"use client";

import { useState, useEffect, useRef } from "react";
import {
  ArrowLeftRight,
  ArrowRight,
  BookOpen,
  ChartNoAxesColumn,
  Check,
  ChevronRight,
  GraduationCap,
  Keyboard,
  Lightbulb,
  LoaderCircle,
  RotateCcw,
  SkipForward,
  UserRound,
} from "lucide-react";
import { toKana } from "wanakana";
import { getGrammarPointById } from "@/data/grammarPoints";
import { ModeToggle } from "@/components/theme-toggle";
import AuthModal from "@/components/AuthModal";
import { ProfileModal, type UserStats } from "@/components/ProfileModal";
import { PlacementTest } from "@/components/PlacementTest";
import { Review, type Result } from "@/components/Review";
import {
  formatPracticeSentence,
  practiceSentence,
  type Direction,
  type FocusReview,
} from "@/lib/practice";
import {
  PLACEMENT_ANSWERS_STORAGE_KEY,
  PLACEMENT_STORAGE_KEY,
  defaultPlacement,
  readPlacementAnswers,
  readPlacementResult,
  serializePlacementAnswers,
  serializePlacementResult,
  type PlacementAnswerRecord,
  type PlacementResult,
} from "@/lib/placement";
import { getRankDifficultyScore } from "@/lib/progression";

async function post(path: string, data: object, method = "POST") {
  return fetch("/api/" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(28000),
  });
}

async function getStats(): Promise<UserStats | null> {
  const response = await fetch("/api/user-stats", {
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error("Account unavailable");
  return response.json();
}

async function saveToAccount(
  placement: PlacementResult,
  answers: PlacementAnswerRecord[],
) {
  const response = await post(
    "user/profile",
    { placementLevel: placement.level, placementAnswers: answers },
    "PATCH",
  );
  if (!response.ok) throw new Error("Could not save placement");
  localStorage.removeItem(PLACEMENT_ANSWERS_STORAGE_KEY);
  return getStats();
}

export default function Home() {
  const [stats, setStats] = useState<UserStats | null>(null);
  const [placement, setPlacement] = useState(defaultPlacement);
  const [modal, setModal] = useState<"auth" | "profile" | "test" | null>(null);
  const [direction, setDirection] = useState<Direction>("en-to-jp");
  const [sentence, setSentence] = useState(() =>
    practiceSentence("en-to-jp", defaultPlacement.level, 0),
  );
  const [answer, setAnswer] = useState("");
  const [pendingReview, setPendingReview] = useState<FocusReview | null>(null);
  const [kana, setKana] = useState(true);
  const [busy, setBusy] = useState<"next" | "checking" | null>(null);
  const [review, setReview] = useState<{
    result: Result | null;
    note: string;
  } | null>(null);
  const [previous, setPrevious] = useState<number>();
  const [hintCount, setHintCount] = useState(0);
  const [notice, setNotice] = useState("");
  const [accountError, setAccountError] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const index = useRef(0);
  const touched = useRef(false);
  const composing = useRef(false);
  const writing = direction === "en-to-jp";
  const level = stats ? getRankDifficultyScore(stats.rank) : placement.level;
  const hints = sentence.hints?.length
    ? sentence.hints
    : sentence.grammarPointsUsed
        .map((id) => getGrammarPointById(id)?.description)
        .filter(Boolean);
  const canRetry = (review?.result?.accuracyScore ?? 0) < 0.95;

  useEffect(() => {
    let cancelled = false;
    async function initialize() {
      const saved = readPlacementResult(
        localStorage.getItem(PLACEMENT_STORAGE_KEY),
      );
      const answers = readPlacementAnswers(
        localStorage.getItem(PLACEMENT_ANSWERS_STORAGE_KEY),
      );
      const mode =
        localStorage.getItem("sj-direction") === "jp-to-en"
          ? "jp-to-en"
          : "en-to-jp";
      let account = await getStats();
      if (cancelled) return;
      if (
        account &&
        !account.totalAttempts &&
        account.placementLevel === defaultPlacement.level &&
        answers.length
      ) {
        account = await saveToAccount(saved, answers);
      }
      if (cancelled) return;
      setStats(account);
      setPlacement(saved);
      if (!touched.current) {
        setDirection(mode);
        setKana(localStorage.getItem("sj-kana") !== "off");
        const start = account
          ? getRankDifficultyScore(account.rank)
          : saved.level;
        index.current = account?.totalAttempts ?? 0;
        setSentence(practiceSentence(mode, start, index.current));
      }
    }
    initialize().catch(() => {
      if (!cancelled) setAccountError(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  function startSentence(next: typeof sentence) {
    touched.current = true;
    setSentence(next);
    setPendingReview(null);
    setReview(null);
    setPrevious(undefined);
    setAnswer("");
    setHintCount(0);
    setNotice("");
    if (window.matchMedia("(pointer:fine)").matches)
      requestAnimationFrame(() =>
        input.current?.focus({ preventScroll: true }),
      );
  }

  function startLocalSentence(mode: Direction, difficulty: number) {
    startSentence(
      pendingReview
        ? formatPracticeSentence(pendingReview.exercise, mode)
        : practiceSentence(mode, difficulty, index.current),
    );
  }

  function switchDirection() {
    const next = writing ? "jp-to-en" : "en-to-jp";
    setDirection(next);
    localStorage.setItem("sj-direction", next);
    index.current++;
    startLocalSentence(next, level);
  }

  async function nextSentence() {
    if (busy) return;
    index.current++;
    if (pendingReview) {
      startLocalSentence(direction, level);
      window.scrollTo({ top: 0 });
      return;
    }
    touched.current = true;
    setBusy("next");
    const fallback = practiceSentence(
      direction,
      level,
      index.current,
      sentence.text,
    );
    try {
      const response = await post("generate-sentence", {
        translationDirection: direction,
        userLevel: level,
      });
      const data = response.ok ? await response.json() : null;
      startSentence(data && data.text !== sentence.text ? data : fallback);
      if (!data)
        setNotice(
          response.status === 429
            ? "Using the practice library until your hourly generation limit resets."
            : "Using a saved exercise while generation is unavailable.",
        );
    } catch {
      startSentence(fallback);
      setNotice("Using a saved exercise while generation is unavailable.");
    } finally {
      setBusy(null);
    }
    window.scrollTo({ top: 0 });
  }

  async function checkAnswer() {
    if (busy || review || !answer.trim() || composing.current) return;
    setBusy("checking");
    touched.current = true;
    const translation = writing && kana ? toKana(answer.trim()) : answer.trim();
    setAnswer(translation);
    try {
      const response = await post("correct-translation", {
        originalText: sentence.text,
        originalLanguage: sentence.language,
        userTranslation: translation,
        targetLanguage: writing ? "ja" : "en",
        grammarPointsUsed: sentence.grammarPointsUsed,
        expectedTranslations: sentence.expectedTranslations,
      });
      if (!response.ok) {
        setReview({
          result: null,
          note:
            response.status === 429
              ? "Hourly feedback limit reached. Compare your answer below or keep practicing with examples."
              : "Feedback is unavailable. Compare your answer below or try again.",
        });
        return;
      }
      const result = await response.json();
      setReview({
        result,
        note:
          stats && !result.progressUpdate && !result.progressError
            ? "Your session expired. Sign in to save future answers."
            : "",
      });
      if (stats || result.progressUpdate) {
        getStats()
          .then(setStats)
          .catch(() => setAccountError(true));
      }
    } catch {
      setReview({
        result: null,
        note: "Could not connect. Compare with the example or try again.",
      });
    } finally {
      setBusy(null);
    }
  }

  function retry() {
    setPrevious(review?.result?.accuracyScore);
    setReview(null);
    requestAnimationFrame(() => input.current?.focus());
  }

  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        modal ||
        busy ||
        e.isComposing ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        !review
      )
        return;
      if (e.key.toLowerCase() === "n") void nextSentence();
      if (e.key.toLowerCase() === "r" && canRetry) retry();
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  });

  async function savePlacement(
    selected: PlacementResult,
    answers: PlacementAnswerRecord[],
  ) {
    if (stats) setStats(await saveToAccount(selected, answers));
    else {
      localStorage.setItem(
        PLACEMENT_STORAGE_KEY,
        serializePlacementResult(selected),
      );
      localStorage.setItem(
        PLACEMENT_ANSWERS_STORAGE_KEY,
        serializePlacementAnswers(answers),
      );
    }
    setPlacement(selected);
    setModal(null);
    index.current = 0;
    startLocalSentence(direction, selected.level);
  }

  function changeAnswer(event: React.ChangeEvent<HTMLTextAreaElement>) {
    touched.current = true;
    const { value, selectionStart } = event.target;
    if (!writing || !kana || composing.current) return setAnswer(value);
    const prefix = toKana(value.slice(0, selectionStart), { IMEMode: true });
    setAnswer(prefix + value.slice(selectionStart));
    if (selectionStart < value.length)
      requestAnimationFrame(() =>
        input.current?.setSelectionRange(prefix.length, prefix.length),
      );
  }

  const close = () => setModal(null);
  return (
    <>
      <header>
        <div className="row nav">
          <div className="brand">
            <span className="sun-logo" aria-hidden="true" />
            Speak in Japanese
          </div>
          <div className="flex items-center gap-3">
            <ModeToggle />
            <button
              className="account"
              onClick={() => setModal(stats ? "profile" : "auth")}
            >
              {stats ? (
                <>
                  <ChartNoAxesColumn size={17} />
                  {stats.rank} · {stats.totalXP} XP
                </>
              ) : (
                <>
                  <UserRound size={16} />
                  Sign in
                </>
              )}
            </button>
          </div>
        </div>
      </header>
      <main className="practice">
        {accountError && (
          <p role="alert">Could not load your account. Refresh to reconnect.</p>
        )}
        <article>
          <div className="landscape">
            <h1>Translation practice</h1>
            <button
              className="switch"
              aria-label="Switch translation direction"
              onClick={switchDirection}
              disabled={!!busy}
            >
              {writing ? "English" : "Japanese"}
              <ArrowLeftRight size={17} />
              {writing ? "Japanese" : "English"}
            </button>
          </div>
          <div className="workbook">
            <div className="row">
              <div className="eyebrow">
                <BookOpen size={17} />
                Translate into {writing ? "Japanese" : "English"}
              </div>
              <button
                className="hint"
                disabled={!!busy}
                aria-expanded={hintCount > 0}
                onClick={() =>
                  setHintCount(hintCount < hints.length ? hintCount + 1 : 0)
                }
              >
                <Lightbulb size={17} />
                {hintCount === 0
                  ? "Hint"
                  : hintCount < hints.length
                    ? "Next hint"
                    : "Hide hints"}
              </button>
            </div>
            <p aria-live="polite" lang={sentence.language} className="prompt">
              {sentence.text}
            </p>
            {hintCount > 0 && (
              <div className="note mb-4">
                {hints.slice(0, hintCount).map((text, i) => (
                  <p key={i}>{text}</p>
                ))}
              </div>
            )}
            {notice && <p className="muted text-sm mb-3">{notice}</p>}
            {pendingReview && (
              <p className="note mb-3" role="status">
                Next review · {pendingReview.name}
              </p>
            )}
            <div className="answer">
              <textarea
                ref={input}
                rows={3}
                maxLength={1000}
                value={answer}
                readOnly={!!busy || !!review}
                onCompositionStart={() => (composing.current = true)}
                onCompositionEnd={() => (composing.current = false)}
                onChange={changeAnswer}
                aria-label="Your translation"
                placeholder={
                  writing
                    ? "Type your Japanese translation…"
                    : "Type your English translation…"
                }
                lang={writing ? "ja" : "en"}
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                onKeyDown={(e) => {
                  if (
                    (e.metaKey || e.ctrlKey) &&
                    e.key === "Enter" &&
                    !e.nativeEvent.isComposing
                  ) {
                    e.preventDefault();
                    void checkAnswer();
                  }
                }}
              />
              <div className="row toolbar">
                {writing && !review ? (
                  <button
                    className="kana"
                    role="switch"
                    aria-checked={kana}
                    disabled={!!busy}
                    onClick={() => {
                      touched.current = true;
                      setKana(!kana);
                      localStorage.setItem("sj-kana", kana ? "off" : "on");
                      input.current?.focus();
                    }}
                  >
                    <span className="track" />
                    Auto kana
                  </button>
                ) : (
                  <span />
                )}
                <small>{answer.length} / 1000</small>
              </div>
            </div>
            {writing && !review && (
              <p className="typing-tip">
                <Keyboard size={16} />
                {kana
                  ? "Type in romaji, e.g. sushi → すし. Use ha for は."
                  : "Use your Japanese keyboard or turn on auto kana."}
              </p>
            )}
            {review && (
              <Review sentence={sentence} {...review} previous={previous} />
            )}
            <div className="row actions">
              {review ? (
                <>
                  {canRetry ? (
                    <button
                      className="secondary"
                      disabled={!!busy}
                      onClick={retry}
                    >
                      <RotateCcw size={16} />
                      Try again
                    </button>
                  ) : (
                    <span />
                  )}
                  <button
                    className="primary"
                    disabled={!!busy}
                    onClick={nextSentence}
                  >
                    {busy ? (
                      <LoaderCircle className="animate-spin" size={18} />
                    ) : null}
                    Next sentence
                    <ArrowRight size={18} />
                  </button>
                </>
              ) : (
                <>
                  <button
                    className="skip"
                    disabled={!!busy}
                    onClick={nextSentence}
                  >
                    {busy === "next" ? (
                      <LoaderCircle className="animate-spin" size={17} />
                    ) : (
                      <SkipForward size={17} />
                    )}
                    Skip
                  </button>
                  <button
                    className="primary"
                    disabled={!!busy || !answer.trim()}
                    onClick={checkAnswer}
                  >
                    {busy === "checking" ? (
                      <>
                        <LoaderCircle className="animate-spin" size={18} />
                        Checking…
                      </>
                    ) : (
                      <>
                        Check answer
                        <Check size={18} />
                      </>
                    )}
                  </button>
                </>
              )}
            </div>
          </div>
        </article>
        <div className="row footer">
          <button
            className="link"
            disabled={!!busy}
            onClick={() => setModal("test")}
          >
            <GraduationCap size={19} />
            Placement test
            <ChevronRight size={14} />
          </button>
          <span className="shortcut">
            {review ? (
              <>
                <kbd>N</kbd> Next{" "}
                {canRetry && (
                  <>
                    <kbd>R</kbd> Retry
                  </>
                )}
              </>
            ) : (
              <>
                <kbd>Ctrl / ⌘</kbd> + <kbd>Enter</kbd> to check
              </>
            )}
          </span>
        </div>
      </main>
      {modal === "auth" && <AuthModal onClose={close} />}
      {modal === "profile" && stats && (
        <ProfileModal
          stats={stats}
          onClose={close}
          focus={
            busy === "next"
              ? undefined
              : {
                  current: sentence,
                  selected: pendingReview,
                  onChange: setPendingReview,
                }
          }
        />
      )}
      {modal === "test" && (
        <PlacementTest onClose={close} onSave={savePlacement} />
      )}
    </>
  );
}
