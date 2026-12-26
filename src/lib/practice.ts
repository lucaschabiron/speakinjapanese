import { practiceCorpus, type PracticeSentence } from "@/data/practiceCorpus";
import type { GeneratedSentence } from "./openai";
import { placementRank } from "./placement";

export type Direction = "en-to-jp" | "jp-to-en";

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
  const sentence = translateFrom(pool[index % pool.length], direction);
  return sentence.text === previous
    ? translateFrom(pool[(index + 1) % pool.length], direction)
    : sentence;
}

export function practiceForPoint(direction: Direction, id: string) {
  const item = practiceCorpus.find((entry) =>
    entry.grammarPointsUsed.includes(id),
  );
  return item && translateFrom(item, direction);
}

function translateFrom(
  item: PracticeSentence,
  direction: Direction,
): GeneratedSentence {
  const writing = direction === "en-to-jp";
  return {
    text: writing ? item.english[0] : item.japanese,
    language: writing ? "en" : "ja",
    expectedTranslations: writing ? [item.japanese] : item.english,
    grammarPointsUsed: item.grammarPointsUsed,
    topic: item.topic,
    hints: item.hints,
    difficulty: item.difficulty,
  };
}
