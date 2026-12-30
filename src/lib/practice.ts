import { practiceCorpus, type PracticeSentence } from "@/data/practiceCorpus";
import type { GeneratedSentence } from "./openai";
import { placementRank } from "./placement";

export type Direction = "en-to-jp" | "jp-to-en";
export type Exercise = GeneratedSentence & Pick<PracticeSentence, "grammarNotes">;

export function practiceSentence(
  direction: Direction,
  level: number,
  index: number,
  previous?: string,
): Exercise {
  const rank = placementRank(level).toLowerCase();
  const pool = practiceCorpus.filter(
    (item) =>
      item.id.startsWith(rank) ||
      (rank === "n5" && item.id === "en-1") ||
      (rank === "n4" && item.id === "en-2"),
  );
  const writing = direction === "en-to-jp";
  const source = (item: (typeof pool)[number]) =>
    writing ? item.english[0] : item.japanese;
  let item = pool[index % pool.length];
  if (source(item) === previous) item = pool[(index + 1) % pool.length];
  return {
    text: source(item),
    language: writing ? "en" : "ja",
    expectedTranslations: writing ? [item.japanese] : item.english,
    grammarPointsUsed: item.grammarPointsUsed,
    grammarNotes: item.grammarNotes,
    topic: item.topic,
    hints: item.hints,
    difficulty: item.difficulty,
  };
}
