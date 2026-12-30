import { useEffect, useRef } from "react";
import type { TranslationCorrection } from "@/lib/openai";
import type { Exercise } from "@/lib/practice";
import { getGrammarPointById } from "@/data/grammarPoints";

export type Result = TranslationCorrection & {
  progressUpdate?: {
    xpGain: number;
    masteryChanges: { name: string; delta: number }[];
  };
  progressError?: boolean;
};

export function Review({
  sentence,
  result,
  note,
  previous,
}: {
  sentence: Exercise;
  result: Result | null;
  note: string;
  previous?: number;
}) {
  const review = useRef<HTMLElement>(null);
  useEffect(() => {
    review.current?.focus({ preventScroll: true });
    review.current?.scrollIntoView({ block: "nearest" });
  }, []);
  const improvement =
    result && previous !== undefined
      ? Math.round((result.accuracyScore - previous) * 100)
      : 0;
  const change = result?.progressUpdate?.masteryChanges[0];
  const references = Array.from(
    new Set(
      [result?.correctedVersion, ...sentence.expectedTranslations].filter(
        Boolean,
      ),
    ),
  );
  return (
    <section
      className="review"
      ref={review}
      tabIndex={-1}
      aria-label="Translation review"
      aria-live="polite"
    >
      {note && <p className="note">{note}</p>}
      {result && (
        <>
          <div className="row">
            <h2>
              {Math.round(result.accuracyScore * 100)}% ·{" "}
              {result.accuracyScore >= 0.9
                ? "Excellent!"
                : result.accuracyScore >= 0.7
                  ? "Good work"
                  : "Keep practicing"}
            </h2>
            {improvement !== 0 && (
              <strong>
                {improvement > 0 ? "+" : ""}
                {improvement} pts
              </strong>
            )}
          </div>
          <p>{result.feedback}</p>
          {sentence.language === "ja" ? (
            <p className="muted text-sm">
              This score reflects your understanding of the Japanese sentence.
            </p>
          ) : (
            <div className="scores">
              {[
                ["Meaning", result.meaningScore],
                ["Grammar", result.grammarScore],
                ["Naturalness", result.naturalnessScore],
              ].map(([label, score]) => (
                <div key={label}>
                  {label} <strong>{Math.round(Number(score) * 100)}%</strong>
                  <progress
                    aria-label={String(label)}
                    value={Number(score)}
                    max="1"
                  />
                </div>
              ))}
            </div>
          )}
          {result.progressError && (
            <p role="alert">
              Your correction is available, but your progress could not be saved.
              XP and grammar mastery from this answer may be missing from your
              progress. You can continue practicing with Next sentence.
            </p>
          )}
          {result.progressUpdate && (
            <p className="note">
              +{result.progressUpdate.xpGain} XP{" "}
              {change && (
                <>
                  {" "}
                  · {change.name} {change.delta > 0 ? "+" : ""}
                  {change.delta} mastery
                </>
              )}
            </p>
          )}
        </>
      )}
      <div>
        <h3>
          {result?.correctedVersion
            ? "Suggested translation"
            : "Example translation"}
        </h3>
        <p
          className="text-xl mt-1"
          lang={sentence.language === "ja" ? "en" : "ja"}
        >
          {references[0]}
        </p>
      </div>
      {references.length > 1 && (
        <details>
          <summary>Other translations</summary>
          {references.slice(1).map((text) => (
            <p key={text} lang={sentence.language === "ja" ? "en" : "ja"}>
              {text}
            </p>
          ))}
        </details>
      )}
      {result && (
        <details>
          <summary>Detailed feedback</summary>
          {[
            ...result.strengths,
            ...result.grammarFeedback,
            ...result.suggestions,
          ].map((s, i) => (
            <p key={i}>{s}</p>
          ))}
        </details>
      )}
      <details>
        <summary>Grammar notes</summary>
        {sentence.grammarPointsUsed.map((id) => {
          const point = getGrammarPointById(id);
          const context = sentence.grammarNotes?.[id];
          return (
            point && (
              <p key={id}>
                <strong>{point.name}</strong> · {point.description}
                <br />
                <span lang="ja">
                  {context?.construction ?? point.examples[0]}
                </span>
                {context && (
                  <>
                    <br />
                    {context.explanation}
                  </>
                )}
              </p>
            )
          );
        })}
      </details>
    </section>
  );
}
