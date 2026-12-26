import { gradePlacementStage } from "@/lib/grade-placement";
import { answerLimit, stageSize, stages } from "@/lib/placement";
import { checkRateLimit, getRateLimitIdentifier } from "@/lib/rate-limit";

// Placement never creates practice attempts, awards XP or consumes the practice quota.
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const { stage, answers } = body ?? {};
  if (
    !Number.isInteger(stage) ||
    !stages[stage] ||
    !Array.isArray(answers) ||
    answers.length !== stageSize ||
    !answers.every(
      (a: unknown) =>
        a === null ||
        (typeof a === "string" && a.trim() && a.length <= answerLimit),
    )
  ) {
    return Response.json({ error: "Invalid round" }, { status: 400 });
  }
  const limit = checkRateLimit("placement:" + getRateLimitIdentifier(request), {
    maxRequests: 20,
    windowMs: 60 * 60 * 1000,
  });
  if (!limit.allowed)
    return Response.json({ error: "Too many rounds" }, { status: 429 });
  try {
    return Response.json(await gradePlacementStage(stage, answers));
  } catch {
    // Timeouts and malformed model output must not turn into incorrect answers.
    return Response.json({ error: "Grading unavailable" }, { status: 503 });
  }
}
