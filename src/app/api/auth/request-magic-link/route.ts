import { checkRateLimit, getRateLimitIdentifier } from '@/lib/rate-limit';
import { NextRequest, NextResponse } from 'next/server';
import { createMagicLinkSession } from '@/lib/auth';

export async function POST(request: NextRequest) {
  try {
    const email = (await request.json().catch(() => null))?.email;

    if (typeof email !== 'string' || email.length > 254 || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email.trim())) {
      return NextResponse.json(
        { error: 'Valid email address is required' },
        { status: 400 }
      );
    }

    const windowMs = 15 * 60 * 1000;
    if (!checkRateLimit('login:' + getRateLimitIdentifier(request), { maxRequests: 10, windowMs }).allowed ||
        !checkRateLimit('email:' + email.toLowerCase().trim(), { maxRequests: 3, windowMs }).allowed) {
      return NextResponse.json({ error: 'Too many requests. Try again in 15 minutes.' }, { status: 429 });
    }

    const delivery = await createMagicLinkSession(email.toLowerCase().trim());

    return NextResponse.json({
      message:
        delivery.delivery === 'preview'
          ? 'Magic link generated for local development'
          : 'Magic link sent to your email',
      previewUrl: delivery.previewUrl,
    });
  } catch (error) {
    console.error('Error creating magic link:', error);
    return NextResponse.json(
      { error: 'Failed to send magic link' },
      { status: 500 }
    );
  }
}
