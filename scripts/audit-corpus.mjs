import { readFileSync } from "node:fs";

const source = readFileSync(
  new URL("../src/data/practiceCorpus.ts", import.meta.url),
  "utf8",
);
const ids = [...source.matchAll(/^\s*id:\s*["']([^"']+)["'],/gm)].map(
  (match) => match[1],
);

// Follow the selection rules in src/lib/practice.ts.
for (const rank of ["n5", "n4", "n3", "n2", "n1"]) {
  const count = ids.filter(
    (id) =>
      id.startsWith(rank) ||
      (rank === "n5" && id === "en-1") ||
      (rank === "n4" && id === "en-2"),
  ).length;
  console.log(`${rank.toUpperCase()} = ${count}`);
}
