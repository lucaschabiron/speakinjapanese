import { practiceCorpus, type PracticeSentence } from "@/data/practiceCorpus";
import type { GeneratedSentence } from "./openai";
import { placementRank } from "./placement";

export type Direction = "en-to-jp" | "jp-to-en";

export interface FocusReview {
  id: string;
  name: string;
  exercise: PracticeSentence;
}

export function focusReview(
  point: Pick<FocusReview, "id" | "name">,
  current: GeneratedSentence,
  index: number,
): FocusReview | null {
  const matches = practiceCorpus.filter(
    (item) =>
      item.grammarPointsUsed.includes(point.id) &&
      item.japanese !== current.text &&
      !item.english.includes(current.text),
  );
  if (!matches.length) return null;
  return {
    id: point.id,
    name: point.name,
    exercise: matches[index % matches.length],
  };
}

function source(item: PracticeSentence, direction: Direction) {
  return direction === "en-to-jp" ? item.english[0] : item.japanese;
}

export function practiceSentence(
  direction: Direction,
  level: number,
  index: number,
  previous?: string,
): GeneratedSentence {
  const rank = placementRank(level).toLowerCase();
  const pool = practiceCorpus.filter(
    (item) =>
      item.id.startsWith(rank) ||
      (rank === "n5" && item.id === "en-1") ||
      (rank === "n4" && item.id === "en-2"),
  );
  let item = pool[index % pool.length];
  if (source(item, direction) === previous) item = pool[(index + 1) % pool.length];
  return formatPracticeSentence(item, direction);
}

export function formatPracticeSentence(
  item: PracticeSentence,
  direction: Direction,
): GeneratedSentence {
  const writing = direction === "en-to-jp";
  return {
    text: source(item, direction),
    language: writing ? "en" : "ja",
    expectedTranslations: writing ? [item.japanese] : item.english,
    grammarPointsUsed: item.grammarPointsUsed,
    topic: item.topic,
    hints: item.hints,
    difficulty: item.difficulty,
  };
}
