import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME, validateAuthSession } from '@/lib/auth';
import { getUserLearningProfile } from '@/lib/adaptive';

export async function GET(request: NextRequest) {
  try {
    const authToken = request.cookies.get(AUTH_COOKIE_NAME)?.value;

    if (!authToken) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    const userId = await validateAuthSession(authToken);

    if (!userId) {
      return NextResponse.json(
        { error: 'Invalid session' },
        { status: 401 }
      );
    }

    const profile = await getUserLearningProfile(userId);

    return NextResponse.json(profile);
  } catch (error) {
    console.error('Error fetching user profile:', error);
    return NextResponse.json(
      { error: 'Failed to fetch profile' },
      { status: 500 }
    );
  }
}
