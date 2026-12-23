import { useLayoutEffect, useRef, useState } from "react";
import { Dialog } from "./Dialog";
import {
  defaultPlacement,
  getNextPlacementQuestion,
  updatePlacementEstimate,
  shufflePlacementQuestion,
  finalizePlacementResult,
  placementQuestionBank,
  type PlacementAnswerRecord,
  type PlacementResult,
} from "@/lib/placement";

export function PlacementTest({
  onClose,
  onSave,
}: {
  onClose: () => void;
  onSave: (
    result: PlacementResult,
    answers: PlacementAnswerRecord[],
  ) => Promise<void>;
}) {
  const [estimate, setEstimate] = useState(defaultPlacement.level);
  const [answers, setAnswers] = useState<PlacementAnswerRecord[]>([]);
  const [question, setQuestion] = useState(() =>
    shufflePlacementQuestion(
      getNextPlacementQuestion(defaultPlacement.level, []),
    ),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const result = finalizePlacementResult(answers, estimate);
  const questionFocus = useRef<HTMLHeadingElement>(null);
  const resultFocus = useRef<HTMLParagraphElement>(null);

  useLayoutEffect(() => {
    if (answers.length === 0) return;
    if (question) questionFocus.current?.focus();
    else resultFocus.current?.focus();
  }, [answers.length, question]);

  function choose(isCorrect: boolean) {
    if (!question) return;
    const level = updatePlacementEstimate(
      estimate,
      question.difficulty,
      isCorrect,
    );
    const next = [
      ...answers,
      { questionId: question.id, difficulty: question.difficulty, isCorrect },
    ];
    setAnswers(next);
    setEstimate(level);
    setQuestion(
      shufflePlacementQuestion(
        getNextPlacementQuestion(
          level,
          next.map((a) => a.questionId),
          isCorrect,
          question.id,
        ),
      ),
    );
  }
  async function save() {
    setSaving(true);
    try {
      await onSave(result, answers);
    } catch {
      setSaving(false);
      setError(true);
    }
  }
  return (
    <Dialog title="Placement test" onClose={saving ? () => {} : onClose}>
      {question ? (
        <div aria-live="polite">
          <p className="muted">
            Question {answers.length + 1} of {placementQuestionBank.length}
          </p>
          <progress
            aria-label="Test progress"
            value={answers.length}
            max={placementQuestionBank.length}
          />
          <h3 ref={questionFocus} tabIndex={-1} className="my-5">
            {question.prompt.replaceAll("`", "")}
          </h3>
          <div className="grid gap-2">
            {question.choices.map((choice, i) => (
              <button
                className="choice"
                key={i}
                onClick={() => choose(choice.isCorrect)}
              >
                {choice.text}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <p ref={resultFocus} tabIndex={-1}>
            You answered {answers.filter((a) => a.isCorrect).length} of{" "}
            {answers.length} correctly.
          </p>
          <p>
            Suggested starting point
            <br />
            <strong>{result.label}</strong>
          </p>
          {error && <p role="alert">Could not save your result. Try again.</p>}
          <button className="primary" disabled={saving} onClick={save}>
            {saving ? "Saving…" : "Start practicing"}
          </button>
        </div>
      )}
    </Dialog>
  );
}
