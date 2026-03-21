import { NextRequest, NextResponse } from 'next/server';
import { createMagicLinkSession } from '@/lib/auth';

export async function POST(request: NextRequest) {
  try {
    const { email } = await request.json();

    if (!email || !email.includes('@')) {
      return NextResponse.json(
        { error: 'Valid email address is required' },
        { status: 400 }
      );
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
