import { NextRequest, NextResponse } from 'next/server';
import { validateMagicLinkToken, createAuthSession } from '@/lib/auth';

export async function POST(request: NextRequest) {
  try {
    const { token } = await request.json();

    if (!token) {
      return NextResponse.json(
        { error: 'Token is required' },
        { status: 400 }
      );
    }

    const userId = await validateMagicLinkToken(token);

    if (!userId) {
      return NextResponse.json(
        { error: 'Invalid or expired magic link' },
        { status: 401 }
      );
    }

    // Create long-term auth session
    const authToken = await createAuthSession(userId);

    return NextResponse.json({
      message: 'Successfully authenticated',
      authToken
    });
  } catch (error) {
    console.error('Error verifying magic link:', error);
    return NextResponse.json(
      { error: 'Failed to verify magic link' },
      { status: 500 }
    );
  }
}