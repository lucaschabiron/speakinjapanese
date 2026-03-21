import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getConfiguredModel } from "@/lib/openai";

export async function GET() {
  const checks = {
    database: false,
    openaiKeyConfigured: Boolean(process.env.OPENAI_API_KEY),
    appUrlConfigured: Boolean(process.env.APP_URL),
    emailConfigured: Boolean(
      process.env.EMAIL_SERVER_HOST &&
        process.env.EMAIL_SERVER_PORT &&
        process.env.EMAIL_SERVER_USER &&
        process.env.EMAIL_SERVER_PASSWORD &&
        process.env.EMAIL_FROM
    ),
  };

  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.database = true;
  } catch (error) {
    console.error("Healthcheck database probe failed:", error);
  }

  const healthy = checks.database && checks.openaiKeyConfigured;

  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      checks,
      models: {
        generation: getConfiguredModel("generation"),
        correction: getConfiguredModel("correction"),
      },
    },
    { status: healthy ? 200 : 503 }
  );
}
