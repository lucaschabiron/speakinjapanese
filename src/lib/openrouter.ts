export type ModelTask = "generation" | "correction";
export type StructuredRequest = {
  task: ModelTask;
  instructions: string;
  input: string;
  schemaName: string;
  schema: Record<string, unknown>;
  maxOutputTokens: number;
};

export function openRouterModel(task: ModelTask): string {
  return task === "generation"
    ? process.env.OPENROUTER_GENERATION_MODEL?.trim() ||
        "mistralai/mistral-5-nano"
    : process.env.OPENROUTER_CORRECTION_MODEL?.trim() ||
        "mistralai/mistral-5-flash";
}

export async function requestOpenRouter<T>(
  params: StructuredRequest,
  apiKey: string,
): Promise<T> {
  const model = openRouterModel(params.task);
  const response = await fetch(
    "https://openrouter.ai/api/v1/chat/completions",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + apiKey,
      },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: params.instructions },
          { role: "user", content: params.input },
        ],
        // Mistral 5 shares the output budget between reasoning and the final JSON.
        max_tokens: params.maxOutputTokens + 1024,
        reasoning: { effort: "low", exclude: true },
        provider: {
          require_parameters: true,
          data_collection: "deny",
          zdr: true,
        },
        response_format: {
          type: "json_schema",
          json_schema: {
            name: params.schemaName,
            strict: true,
            schema: params.schema,
          },
        },
      }),
    },
  );
  // Never log upstream bodies, which may contain the learner's text.
  if (!response.ok) throw new Error("OpenRouter HTTP " + response.status);
  const payload = await response.json();
  const choice = payload?.choices?.[0];
  const content = choice?.message?.content;
  if (
    payload?.error ||
    choice?.error ||
    choice?.finish_reason !== "stop" ||
    typeof content !== "string" ||
    !content.trim()
  ) {
    throw new Error("Incomplete OpenRouter response");
  }
  try {
    return JSON.parse(content) as T;
  } catch {
    throw new Error("Invalid OpenRouter JSON");
  }
}
