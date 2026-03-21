import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME, validateAuthSession } from '@/lib/auth';
import { getUserLearningProfile, seedUserProgressFromPlacement } from '@/lib/adaptive';
import { prisma } from '@/lib/prisma';
import { readPlacementAnswers } from '@/lib/placement';
import { getPlacementLabel, getPlacementResult } from '@/lib/placement';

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

export async function PATCH(request: NextRequest) {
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

    const body = await request.json();
    const numericPlacementLevel = Number(body.placementLevel);
    const placement = getPlacementResult(
      Number.isFinite(numericPlacementLevel) ? numericPlacementLevel : 25
    );
    const placementLabel = typeof body.placementLabel === 'string' && body.placementLabel.trim().length > 0
      ? body.placementLabel.trim()
      : getPlacementLabel(placement.level);
    const placementAnswers = Array.isArray(body.placementAnswers)
      ? readPlacementAnswers(JSON.stringify(body.placementAnswers))
      : [];

    await prisma.user.update({
      where: { id: userId },
      data: {
        placementLevel: placement.level,
        placementLabel,
      } as never,
    });

    await seedUserProgressFromPlacement(userId, placementAnswers);

    return NextResponse.json({
      placementLevel: placement.level,
      placementLabel,
    });
  } catch (error) {
    console.error('Error updating user profile:', error);
    return NextResponse.json(
      { error: 'Failed to update profile' },
      { status: 500 }
    );
  }
}
