import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME, getAuthCookieOptions, logout } from '@/lib/auth';

export async function POST(request: NextRequest) {
  try {
    const authToken = request.cookies.get(AUTH_COOKIE_NAME)?.value;
    
    if (authToken) {
      await logout(authToken);
    }

    const response = NextResponse.json({ success: true });
    response.cookies.set(AUTH_COOKIE_NAME, '', {
      ...getAuthCookieOptions(0),
      expires: new Date(0),
    });

    return response;
  } catch (error) {
    console.error('Error signing out:', error);
    
    const response = NextResponse.json({ success: true });
    response.cookies.set(AUTH_COOKIE_NAME, '', {
      ...getAuthCookieOptions(0),
      expires: new Date(0),
    });
    
    return response;
  }
}
