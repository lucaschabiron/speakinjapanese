import { randomBytes } from 'crypto';
import { prisma } from './prisma';
import { sendMagicLink } from './email';

export async function generateMagicLinkToken(): Promise<string> {
  return randomBytes(32).toString('hex');
}

export async function createMagicLinkSession(email: string): Promise<string> {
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
      expiresAt
    }
  });

  // Send magic link email
  await sendMagicLink(email, token);

  return token;
}

export async function validateMagicLinkToken(token: string): Promise<string | null> {
  const session = await prisma.session.findUnique({
    where: { token },
    include: { user: true }
  });

  if (!session || session.expiresAt < new Date()) {
    if (session) {
      // Clean up expired session
      await prisma.session.delete({
        where: { id: session.id }
      });
    }
    return null;
  }

  return session.userId;
}

export async function createAuthSession(userId: string): Promise<string> {
  const token = await generateMagicLinkToken();
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days

  await prisma.session.create({
    data: {
      userId,
      token,
      expiresAt
    }
  });

  return token;
}

export async function validateAuthSession(token: string): Promise<string | null> {
  const session = await prisma.session.findUnique({
    where: { token },
    include: { user: true }
  });

  if (!session || session.expiresAt < new Date()) {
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