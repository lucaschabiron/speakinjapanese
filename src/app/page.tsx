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
import type { GeneratedSentence } from "@/lib/openai";
import { practiceSentence, type Direction } from "@/lib/practice";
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

type Correction = {
  translation: string;
  result: Result;
  note: string;
  previous?: number;
};

type Feedback =
  | { view: "editing"; last: Correction | null }
  | { view: "review" | "replay"; last: Correction }
  | { view: "error"; last: Correction | null; note: string };

type Exercise = {
  sentence: GeneratedSentence;
  answer: string;
  hintCount: number;
  notice: string;
  feedback: Feedback;
};

function newExercise(sentence: GeneratedSentence, notice = ""): Exercise {
  return {
    sentence,
    answer: "",
    hintCount: 0,
    notice,
    feedback: { view: "editing", last: null },
  };
}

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
  const [exercise, setExercise] = useState(() =>
    newExercise(practiceSentence("en-to-jp", defaultPlacement.level, 0)),
  );
  const [focus, setFocus] = useState<{
    name: string;
    paused: Exercise;
  } | null>(null);
  const { sentence, answer, feedback, hintCount, notice } = exercise;
  const [kana, setKana] = useState(true);
  const [busy, setBusy] = useState<"next" | "checking" | null>(null);
  const [accountError, setAccountError] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const index = useRef(0);
  const statsVersion = useRef(0);
  const touched = useRef(false);
  const composing = useRef(false);
  const writing = direction === "en-to-jp";
  const level = stats ? getRankDifficultyScore(stats.rank) : placement.level;
  const hints = sentence.hints?.length
    ? sentence.hints
    : sentence.grammarPointsUsed
        .map((id) => getGrammarPointById(id)?.description)
        .filter(Boolean);
  const { view, last } = feedback;
  const editing = view === "editing";
  const review = view === "review" || view === "replay" ? last : null;
  const displayedAnswer = review?.translation ?? answer;
  const canRetry = (review?.result.accuracyScore ?? 0) < 0.95;
  const note = view === "error" ? feedback.note : review?.note ?? "";

  useEffect(() => {
    let cancelled = false;
    function setSentence(initial: GeneratedSentence) {
      setExercise(newExercise(initial));
    }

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
      setPlacement(saved);
      if (!touched.current) {
        setDirection(mode);
        setKana(localStorage.getItem("sj-kana") !== "off");
        index.current = 0;
        setSentence(practiceSentence(mode, saved.level, index.current));
      }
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
      if (cancelled || statsVersion.current) return;
      setStats(account);
      if (account && !touched.current) {
        const start = getRankDifficultyScore(account.rank);
        index.current = account.totalAttempts;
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

  function openExercise(next: Exercise, focusAnswer = false) {
    touched.current = true;
    setExercise(next);
    if (focusAnswer || window.matchMedia("(pointer:fine)").matches)
      requestAnimationFrame(() =>
        input.current?.focus({ preventScroll: true }),
      );
  }

  function startFocus(target: GeneratedSentence, name: string) {
    if (busy || focus) return;
    setFocus({ name, paused: exercise });
    setModal(null);
    openExercise(newExercise(target), true);
    window.scrollTo({ top: 0 });
  }

  function switchDirection() {
    if (
      answer.length > 0 &&
      (!review || answer.trim() !== review.translation) &&
      !window.confirm("Switch translation direction and discard your current answer?")
    ) {
      input.current?.focus({ preventScroll: true });
      return;
    }
    const next = writing ? "jp-to-en" : "en-to-jp";
    setDirection(next);
    openExercise(newExercise(practiceSentence(next, level, ++index.current)));
    try {
      localStorage.setItem("sj-direction", next);
    } catch {
      // Keep using the selected direction for this session if storage is unavailable.
    }
  }

  async function nextSentence(focusAnswer = false) {
    if (busy) return;
    if (focus) {
      setFocus(null);
      openExercise(focus.paused, focusAnswer);
      window.scrollTo({ top: 0 });
      return;
    }
    touched.current = true;
    setBusy("next");
    const fallback = practiceSentence(
      direction,
      level,
      ++index.current,
      sentence.text,
    );
    const unavailable = "Using a saved exercise while generation is unavailable.";
    try {
      const response = await post("generate-sentence", {
        translationDirection: direction,
        userLevel: level,
      });
      const data = response.ok ? await response.json() : null;
      const next = data && data.text !== sentence.text ? data : fallback;
      const message = data
        ? ""
        : response.status === 429
          ? "Using the practice library until your hourly generation limit resets."
          : unavailable;
      openExercise(newExercise(next, message), focusAnswer);
    } catch {
      openExercise(newExercise(fallback, unavailable), focusAnswer);
    } finally {
      setBusy(null);
    }
    window.scrollTo({ top: 0 });
  }

  function showLastCorrection() {
    if (last) setExercise({ ...exercise, feedback: { view: "replay", last } });
  }

  async function checkAnswer() {
    if (busy || !editing || !answer.trim() || composing.current) return;
    const translation = writing && kana ? toKana(answer.trim()) : answer.trim();
    if (translation === last?.translation) return showLastCorrection();
    setBusy("checking");
    touched.current = true;
    const submitted = { ...exercise, answer: translation };
    setExercise(submitted);
    function setFeedback(feedback: Feedback) {
      setExercise({ ...submitted, feedback });
    }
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
        setFeedback({
          view: "error",
          last,
          note:
            response.status === 429
              ? "Hourly feedback limit reached. Compare your answer below or keep practicing with examples."
              : "Feedback is unavailable. Compare your answer below or try again.",
        });
        return;
      }
      const result = await response.json();
      setFeedback({
        view: "review",
        last: {
          translation,
          result,
          previous: last?.result.accuracyScore,
          note:
            stats && !result.progressUpdate && !result.progressError
              ? "Your session expired. Sign in to save future answers."
              : "",
        },
      });
      if (stats || result.progressUpdate) {
        const version = ++statsVersion.current;
        getStats()
          .then((account) => {
            if (version !== statsVersion.current) return;
            setStats(account);
            setAccountError(false);
          })
          .catch(() => {
            if (version === statsVersion.current) setAccountError(true);
          });
      }
    } catch {
      setFeedback({
        view: "error",
        last,
        note: "Could not connect. Compare with the example or try again.",
      });
    } finally {
      setBusy(null);
    }
  }

  function retry() {
    setExercise({ ...exercise, feedback: { view: "editing", last } });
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
        editing
      )
        return;
      if (e.key.toLowerCase() === "n") void nextSentence(true);
      if (e.key.toLowerCase() === "r" && canRetry) retry();
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  });

  async function savePlacement(
    selected: PlacementResult,
    answers: PlacementAnswerRecord[],
  ) {
    let start = selected.level;
    if (stats) {
      const account = await saveToAccount(selected, answers);
      statsVersion.current++;
      setStats(account);
      if (account) start = getRankDifficultyScore(account.rank);
    } else {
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
    openExercise(newExercise(practiceSentence(direction, start, 0)));
  }

  function changeAnswer(event: React.ChangeEvent<HTMLTextAreaElement>) {
    touched.current = true;
    const { value, selectionStart } = event.target;
    if (!writing || !kana || composing.current)
      return setExercise({ ...exercise, answer: value });
    const prefix = toKana(value.slice(0, selectionStart), { IMEMode: true });
    setExercise({ ...exercise, answer: prefix + value.slice(selectionStart) });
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
              aria-label={
                writing
                  ? "Switch translation direction (currently English to Japanese)"
                  : "Switch translation direction (currently Japanese to English)"
              }
              onClick={switchDirection}
              disabled={!!busy || !!focus}
            >
              {writing ? "English" : "Japanese"}
              <ArrowLeftRight size={17} />
              {writing ? "Japanese" : "English"}
            </button>
          </div>
          <div className="workbook">
            {focus && (
              <p className="note mb-4">
                <strong>Focused practice · {focus.name}</strong>
                <br />
                Choose Resume to return to your original translation.
              </p>
            )}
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
                  setExercise({
                    ...exercise,
                    hintCount: hintCount < hints.length ? hintCount + 1 : 0,
                  })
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
            <div className="answer">
              <textarea
                ref={input}
                rows={3}
                maxLength={1000}
                value={displayedAnswer}
                readOnly={!!busy || !editing}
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
                spellCheck={!writing}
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
                {writing && editing ? (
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
                <small>{displayedAnswer.length} / 1000</small>
              </div>
            </div>
            {writing && editing && (
              <p className="typing-tip">
                <Keyboard size={16} />
                {kana
                  ? "Type in romaji, e.g. sushi → すし. Use ha for は."
                  : "Use your Japanese keyboard or turn on auto kana."}
              </p>
            )}
            {editing && last && (
              <div>
                <button
                  className="link mt-1"
                  disabled={!!busy}
                  onClick={showLastCorrection}
                >
                  <BookOpen size={16} />
                  View last correction
                </button>
              </div>
            )}
            {!editing && (
              <Review
                sentence={sentence}
                result={review?.result ?? null}
                note={
                  view === "replay"
                    ? `Last correction. No new attempt recorded. ${note}`.trim()
                    : note
                }
                previous={review?.previous}
              />
            )}
            <p role="status" className="sr-only">
              {busy === "checking" ? "Checking your answer…" : ""}
            </p>
            <div className="row actions">
              {!editing ? (
                <>
                  {canRetry ? (
                    <button
                      className="secondary"
                      disabled={!!busy}
                      onClick={retry}
                    >
                      <RotateCcw size={16} />
                      {view === "replay" ? "Back to editing" : "Try again"}
                    </button>
                  ) : (
                    <span />
                  )}
                  <button
                    className="primary"
                    disabled={!!busy}
                    onClick={(event) => nextSentence(event.detail === 0)}
                  >
                    {busy ? (
                      <LoaderCircle className="animate-spin" size={18} />
                    ) : null}
                    {focus
                      ? "Resume"
                      : busy === "next"
                        ? "Loading next sentence…"
                        : "Next sentence"}
                    <ArrowRight size={18} />
                  </button>
                </>
              ) : (
                <>
                  <button
                    className="skip"
                    disabled={!!busy}
                    onClick={(event) => nextSentence(event.detail === 0)}
                  >
                    {busy === "next" ? (
                      <LoaderCircle className="animate-spin" size={17} />
                    ) : focus ? (
                      <ArrowRight size={17} />
                    ) : (
                      <SkipForward size={17} />
                    )}
                    {focus ? "Resume" : "Skip"}
                  </button>
                  <button
                    className="primary"
                    disabled={!!busy || !answer.trim()}
                    aria-keyshortcuts="Control+Enter Meta+Enter"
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
            disabled={!!busy || !!focus}
            onClick={() => setModal("test")}
          >
            <GraduationCap size={19} />
            Placement test
            <ChevronRight size={14} />
          </button>
          <span className="shortcut">
            {!editing ? (
              <>
                <kbd>N</kbd> {focus ? "Resume" : "Next"}{" "}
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
          practice={busy || focus ? undefined : { direction, start: startFocus }}
        />
      )}
      {modal === "test" && (
        <PlacementTest autoKana={kana} onClose={close} onSave={savePlacement} />
      )}
    </>
  );
}
