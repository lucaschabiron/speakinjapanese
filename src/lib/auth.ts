import { randomBytes } from 'crypto';
import { SessionType } from '@prisma/client';
import type { ResponseCookie } from 'next/dist/compiled/@edge-runtime/cookies';
import { prisma } from './prisma';
import { sendMagicLink, type MagicLinkDelivery } from './email';

export const AUTH_COOKIE_NAME = 'auth-token';
export const AUTH_SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

export function getAuthCookieOptions(
  maxAge: number = AUTH_SESSION_MAX_AGE_SECONDS
): Partial<ResponseCookie> {
  return {
    path: '/',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge,
  };
}

export async function generateMagicLinkToken(): Promise<string> {
  return randomBytes(32).toString('hex');
}

export async function createMagicLinkSession(email: string): Promise<MagicLinkDelivery> {
  const token = await generateMagicLinkToken();
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

  // Find or create user
  let user = await prisma.user.findUnique({
    where: { email }
  });

  if (!user) {
    user = await prisma.user.create({
      data: { email }
    });
  }

  // Create session
  await prisma.session.create({
    data: {
      userId: user.id,
      token,
      type: SessionType.MAGIC_LINK,
      expiresAt
    }
  });

  // Send magic link email
  return sendMagicLink(email, token);
}

export async function exchangeMagicLinkForAuthToken(
  magicLinkToken: string
): Promise<string | null> {
  const now = new Date();
  const session = await prisma.session.findUnique({
    where: { token: magicLinkToken },
  });

  if (!session || session.type !== SessionType.MAGIC_LINK) {
    return null;
  }

  if (session.expiresAt < now) {
    await prisma.session.delete({
      where: { id: session.id },
    });
    return null;
  }

  const authToken = await generateMagicLinkToken();
  const authExpiresAt = new Date(now.getTime() + AUTH_SESSION_MAX_AGE_SECONDS * 1000);

  await prisma.$transaction([
    prisma.session.delete({
      where: { id: session.id },
    }),
    prisma.session.create({
      data: {
        userId: session.userId,
        token: authToken,
        type: SessionType.AUTH,
        expiresAt: authExpiresAt,
      },
    }),
  ]);

  return authToken;
}

export async function validateAuthSession(token: string): Promise<string | null> {
  const session = await prisma.session.findUnique({
    where: { token },
  });

  if (!session || session.type !== SessionType.AUTH || session.expiresAt < new Date()) {
    if (session) {
      await prisma.session.delete({
        where: { id: session.id }
      });
    }
    return null;
  }

  return session.userId;
}

export async function logout(token: string): Promise<void> {
  await prisma.session.deleteMany({
    where: { token }
  });
}
