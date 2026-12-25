import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getConfiguredModel, getModelProvider } from "@/lib/openai";

export async function GET() {
  const provider = getModelProvider();
  const checks = {
    database: false,
    aiKeyConfigured: provider !== null,
    openaiKeyConfigured: Boolean(process.env.OPENAI_API_KEY?.trim()),
    appUrlConfigured: Boolean(process.env.APP_URL),
    emailConfigured: Boolean(
      process.env.EMAIL_SERVER_HOST &&
      process.env.EMAIL_SERVER_PORT &&
      process.env.EMAIL_SERVER_USER &&
      process.env.EMAIL_SERVER_PASSWORD &&
      process.env.EMAIL_FROM,
    ),
  };

  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.database = true;
  } catch (error) {
    console.error("Healthcheck database probe failed:", error);
  }

  const healthy = checks.database && checks.aiKeyConfigured;

  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      checks,
      provider,
      models: {
        generation: getConfiguredModel("generation"),
        correction: getConfiguredModel("correction"),
      },
    },
    { status: healthy ? 200 : 503 },
  );
}
