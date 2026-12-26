export function isValidTranslationSource(
  originalText: unknown,
  expectedTranslations: unknown,
  grammarPointsUsed: unknown,
): boolean {
  return (
    typeof originalText === "string" &&
    originalText.trim().length > 0 &&
    originalText.length <= 1000 &&
    Array.isArray(expectedTranslations) &&
    expectedTranslations.length <= 6 &&
    expectedTranslations.every(
      (text) => typeof text === "string" && text.length <= 1000,
    ) &&
    Array.isArray(grammarPointsUsed) &&
    grammarPointsUsed.length <= 10
  );
}
