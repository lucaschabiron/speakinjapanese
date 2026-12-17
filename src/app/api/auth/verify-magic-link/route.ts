import { NextRequest, NextResponse } from 'next/server';
import {
  AUTH_COOKIE_NAME,
  exchangeMagicLinkForAuthToken,
  getAuthCookieOptions,
} from '@/lib/auth';

export async function POST(request: NextRequest) {
  try {
    const token = (await request.json().catch(() => null))?.token;

    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) {
      return NextResponse.json(
        { error: 'Token is required' },
        { status: 400 }
      );
    }

    const authToken = await exchangeMagicLinkForAuthToken(token);

    if (!authToken) {
      return NextResponse.json(
        { error: 'Invalid or expired magic link' },
        { status: 401 }
      );
    }

    const response = NextResponse.json({
      message: 'Successfully authenticated'
    });

    response.cookies.set(AUTH_COOKIE_NAME, authToken, getAuthCookieOptions());

    return response;
  } catch (error) {
    console.error('Error verifying magic link:', error);
    return NextResponse.json(
      { error: 'Failed to verify magic link' },
      { status: 500 }
    );
  }
}
