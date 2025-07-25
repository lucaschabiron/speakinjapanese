import { NextRequest, NextResponse } from 'next/server';
import { validateAuthSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function POST(request: NextRequest) {
  try {
    // Get the auth token from cookies
    const authToken = request.cookies.get('auth-token')?.value;
    
    if (authToken) {
      // Validate the session and get user ID
      const userId = await validateAuthSession(authToken);
      
      if (userId) {
        // Delete the session from database
        await prisma.session.delete({
          where: { token: authToken }
        });
      }
    }

    // Create response and clear the auth cookie
    const response = NextResponse.json({ success: true });
    response.cookies.set('auth-token', '', {
      expires: new Date(0),
      path: '/',
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict'
    });

    return response;
  } catch (error) {
    console.error('Error signing out:', error);
    
    // Even if there's an error, clear the cookie
    const response = NextResponse.json({ success: true });
    response.cookies.set('auth-token', '', {
      expires: new Date(0),
      path: '/',
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict'
    });
    
    return response;
  }
}