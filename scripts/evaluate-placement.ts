import { gradePlacementStage } from "../src/lib/grade-placement";
import { getConfiguredModel, getModelProvider } from "../src/lib/openai";

// Synthetic paraphrases and near misses. Avoid exact reference matches so that
// the judge actually has to decide. Each row follows the placement bank order.
const rounds = [
  [
    ["didnt go school yesterday", true],
    ["まいにちとしょかんでほんをよみます", false],
    ["This bag wasn't that expensive", true],
    ["昨日りんごを三つ買いました", false],
  ],
  [
    ["I do homework before I get home", false],
    ["あしたあめがふったらバスでいこう", true],
    ["My older brother lived in Osaka three years ago but moved out", false],
    ["この漢字を読むことはできますが、書くことはできません", true],
  ],
  [
    ["My younger brother erased a precious picture of mine", true],
    ["家を早く出たので、電車に間に合った", false],
    ["I made the manager stay and work after closing", false],
    ["私は毎日両親にピアノの練習をさせられた", true],
  ],
  [
    ["If it's cheap it will definitely sell", false],
    ["気が進まなかったけど、彼に真実を伝えるしかなかった", true],
    [
      "We nearly had a deal but the other side abruptly changed the terms",
      true,
    ],
    ["送ってくれた書類を見て、明日までに連絡するよ", false],
  ],
  [
    [
      "Whatever the reason, applications received after the deadline are never accepted",
      true,
    ],
    ["今からやり直せば、必ず締め切りに間に合う", false],
    ["If you're in charge, saying you didn't know is enough", false],
    [
      "ご迷惑をおかけし申し訳ございません。添付のお見積書をご確認いただけますでしょうか。",
      true,
    ],
  ],
] as const;

async function main() {
  const provider = getModelProvider();
  if (!provider)
    throw Error("Set a server-side model key to run this live check.");
  console.log({ provider, model: getConfiguredModel("correction") });
  let falsePositives = 0;
  let falseNegatives = 0;
  let total = 0;
  for (const [stage, round] of rounds.entries()) {
    const start = performance.now();
    const results = await gradePlacementStage(
      stage,
      round.map(([answer]) => answer),
    );
    console.log(
      "Round",
      stage + 1,
      Math.round(performance.now() - start),
      "ms",
    );
    for (const [index, result] of results.entries()) {
      total++;
      if (result.isCorrect === round[index][1]) continue;
      if (result.isCorrect) falsePositives++;
      else falseNegatives++;
      console.log(
        result.questionId,
        result.isCorrect ? "false positive" : "false negative",
      );
    }
  }
  console.log({ total, falsePositives, falseNegatives });
  if (falsePositives || falseNegatives) process.exitCode = 1;
}

main().catch(() => {
  console.error(
    "Live evaluation failed. Check model credentials, quota and response format.",
  );
  process.exitCode = 1;
});
