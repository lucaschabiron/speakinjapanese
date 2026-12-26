import { useEffect, useRef, useState } from "react";
import { toKana } from "wanakana";
import { Dialog } from "./Dialog";
import {
  answerLimit,
  finalizePlacementResult,
  passedStage,
  placementQuestionBank,
  stages,
  stageSize,
  type PlacementAnswerRecord,
  type PlacementFeedback,
  type PlacementResult,
} from "@/lib/placement";

type ReviewItem = PlacementFeedback & { translation: string | null };

async function checkRound(stage: number, answers: (string | null)[]) {
  const response = await fetch("/api/placement", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ stage, answers }),
    signal: AbortSignal.timeout(28000),
  });
  if (response.status === 429) throw new RangeError();
  if (!response.ok) throw new Error();
  const data: PlacementFeedback[] = await response.json();
  if (
    !Array.isArray(data) ||
    data.length !== stageSize ||
    !data.every(
      (item, i) =>
        item.questionId === placementQuestionBank[stage * stageSize + i].id &&
        typeof item.example === "string" &&
        typeof item.isCorrect === "boolean" &&
        item.skipped === (answers[i] === null) &&
        !(item.skipped && item.isCorrect),
    )
  )
    throw new Error();
  return data.map((item, i) => ({ ...item, translation: answers[i] }));
}

function Summary({ items }: { items: ReviewItem[] }) {
  const result = finalizePlacementResult(items);
  const last = items.length / stageSize - 1;
  const passed = passedStage(last, items.slice(-stageSize));
  const right = (target: "en" | "ja") =>
    items.filter(
      (item, i) => placementQuestionBank[i].target === target && item.isCorrect,
    ).length;

  return (
    <>
      <div className="note">
        <p className="muted">Suggested practice</p>
        <strong className="text-xl">{result.label}</strong>
        <p>
          {passed ? (
            "You cleared all five rounds."
          ) : (
            <>
              You got{" "}
              {items.slice(-stageSize).filter((a) => a.isCorrect).length} of 4
              in {stages[last].rank}. This round needs 3 correct
              {stages[last].level >= 70 &&
                ", including both answers in Japanese"}
              .
            </>
          )}
        </p>
      </div>
      <div>
        <p className="row">
          Reading Japanese{" "}
          <span>
            {right("en")} / {items.length / 2}
          </span>
        </p>
        <p className="row">
          Writing Japanese{" "}
          <span>
            {right("ja")} / {items.length / 2}
          </span>
        </p>
        <p className="muted mt-2 text-sm">
          This estimates a starting difficulty for translation practice. It
          doesn’t assess listening or certify a JLPT level.
        </p>
      </div>
      <details>
        <summary>Review translations</summary>
        {items.map((item, i) => {
          const q = placementQuestionBank[i];
          return (
            <section key={q.id} className="mt-4 text-sm">
              <b>
                {i + 1} ·{" "}
                {item.skipped
                  ? "Skipped"
                  : item.isCorrect
                    ? "Correct"
                    : "Needs work"}
              </b>
              <div lang={q.target === "ja" ? "en" : "ja"}>{q.prompt}</div>
              {item.translation && (
                <div className="muted">
                  Yours · <span lang={q.target}>{item.translation}</span>
                </div>
              )}
              <div>
                Example · <span lang={q.target}>{item.example}</span>
              </div>
            </section>
          );
        })}
      </details>
    </>
  );
}

export function PlacementTest({
  onClose,
  onSave,
  autoKana = true,
}: {
  onClose: () => void;
  onSave: (
    result: PlacementResult,
    answers: PlacementAnswerRecord[],
  ) => Promise<void>;
  autoKana?: boolean;
}) {
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [round, setRound] = useState<(string | null)[]>([]);
  const [draft, setDraft] = useState("");
  const [kana, setKana] = useState(autoKana);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState<(string | null)[] | null>(null);
  const drafts = useRef<string[]>([]);
  const input = useRef<HTMLTextAreaElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const composing = useRef(false);
  const stage = items.length / stageSize;
  const done =
    stage === stages.length ||
    (stage > 0 && !passedStage(stage - 1, items.slice(-stageSize)));
  const index = items.length + round.length;
  const question = placementQuestionBank[index];
  const writing = question?.target === "ja";

  useEffect(() => {
    if (index) heading.current?.focus();
  }, [index]);

  async function submit(answers: (string | null)[]) {
    setBusy(true);
    setError("");
    try {
      const checked = await checkRound(stage, answers);
      setItems([...items, ...checked]);
      drafts.current = [];
      setRound([]);
      setRetry(null);
      setDraft("");
    } catch (e) {
      setRetry(answers);
      setError(
        e instanceof RangeError
          ? "Hourly placement limit reached. Keep this window open and retry later."
          : "Couldn’t check this round. Your answers are still here.",
      );
    } finally {
      setBusy(false);
    }
  }

  function advance(skip: boolean) {
    if (busy || composing.current || (!skip && !draft.trim())) return;
    const value = writing && kana ? toKana(draft.trim()) : draft.trim();
    const next = [...round, skip ? null : value];
    if (next.length === stageSize) return submit(next);
    setRound(next);
    setDraft(drafts.current[next.length] ?? "");
  }

  async function save() {
    setBusy(true);
    setError("");
    try {
      const answers = items.map(({ questionId, isCorrect, skipped }) => ({
        questionId,
        isCorrect,
        skipped,
      }));
      await onSave(finalizePlacementResult(answers), answers);
    } catch {
      setBusy(false);
      setError("Could not save your result. Try again.");
    }
  }

  return (
    <Dialog title="Placement test" onClose={busy && done ? () => {} : onClose}>
      {done ? (
        <div className="space-y-4">
          <h3 ref={heading} tabIndex={-1} className="sr-only">
            Your results
          </h3>
          <Summary items={items} />
          {error && <p role="alert">{error}</p>}
          <button className="primary w-full" disabled={busy} onClick={save}>
            {busy ? "Saving…" : "Start practicing"}
          </button>
        </div>
      ) : (
        <div>
          <div className="row muted text-sm">
            <span>{stages[stage].rank} round</span>
            <span>
              {round.length + 1} of {stageSize}
            </span>
          </div>
          <progress
            aria-label="Round progress"
            value={round.length + 1}
            max={stageSize}
          />
          <h3 ref={heading} tabIndex={-1} className="mt-5 mb-3 outline-none">
            <span className="muted block text-sm mb-1">
              {writing
                ? "Translate into Japanese"
                : "Explain the meaning in English"}
            </span>
            <span
              lang={writing ? "en" : "ja"}
              className="text-xl leading-relaxed"
            >
              {question.prompt}
            </span>
          </h3>
          <div className="answer">
            <textarea
              key={question.id}
              ref={input}
              rows={2}
              maxLength={answerLimit}
              lang={question.target}
              value={draft}
              aria-label="Your placement translation"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              readOnly={busy}
              placeholder={
                writing ? "Write in Japanese…" : "English grammar isn’t graded."
              }
              onCompositionStart={() => (composing.current = true)}
              onCompositionEnd={() => (composing.current = false)}
              onKeyDown={(e) => {
                if (
                  (e.ctrlKey || e.metaKey) &&
                  e.key === "Enter" &&
                  !e.nativeEvent.isComposing &&
                  !retry
                ) {
                  e.preventDefault();
                  void advance(false);
                }
              }}
              onChange={(e) => {
                setRetry(null);
                setError("");
                const { value, selectionStart } = e.target;
                if (!writing || !kana || composing.current)
                  return setDraft(value);
                const prefix = toKana(value.slice(0, selectionStart), {
                  IMEMode: true,
                });
                setDraft(prefix + value.slice(selectionStart));
                if (selectionStart < value.length)
                  requestAnimationFrame(() =>
                    input.current?.setSelectionRange(
                      prefix.length,
                      prefix.length,
                    ),
                  );
              }}
            />
            {writing && (
              <div className="row toolbar">
                <button
                  className="kana"
                  role="switch"
                  aria-checked={kana}
                  disabled={busy}
                  onClick={() => {
                    setKana(!kana);
                    input.current?.focus();
                  }}
                >
                  <span className="track" /> Auto kana
                </button>
                <small>{kana ? "sushi → すし" : "Japanese keyboard"}</small>
              </div>
            )}
          </div>
          <p className="muted text-sm mt-3">
            {stage === 0 && round.length === 0
              ? "Translate four sentences per round. Get three right to continue, up to five rounds. Skip anything you don’t know."
              : stages[stage].level >= 70
                ? "You need three correct, including both translations into Japanese."
                : "Use your own words. Skipped translations count as missed."}
          </p>
          {error && (
            <p role="alert" className="mt-3">
              {error}
            </p>
          )}
          <div className="row mt-4 flex-wrap">
            <button
              className="skip"
              disabled={busy}
              onClick={() => advance(true)}
            >
              I don’t know
            </button>
            <button
              className="primary"
              disabled={busy || (!retry && !draft.trim())}
              onClick={() => (retry ? submit(retry) : advance(false))}
            >
              {busy
                ? "Checking…"
                : retry
                  ? "Retry round"
                  : round.length === stageSize - 1
                    ? "Check round"
                    : "Next"}
            </button>
          </div>
          {round.length > 0 && (
            <button
              className="link mt-3"
              disabled={busy}
              onClick={() => {
                drafts.current[round.length] = draft;
                setDraft(round[round.length - 1] ?? "");
                setRound(round.slice(0, -1));
                setRetry(null);
                setError("");
              }}
            >
              Back
            </button>
          )}
        </div>
      )}
    </Dialog>
  );
}
