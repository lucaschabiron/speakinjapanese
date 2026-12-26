import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME, validateAuthSession } from '@/lib/auth';
import { getUserLearningProfile, seedUserProgressFromPlacement } from '@/lib/adaptive';
import { prisma } from '@/lib/prisma';
import { parsePlacementAnswers, finalizePlacementResult } from '@/lib/placement';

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

    const body = await request.json().catch(() => null);
    const placementAnswers = parsePlacementAnswers(body?.placementAnswers);
    if (!placementAnswers) {
      return NextResponse.json({ error: 'Invalid placement' }, { status: 400 });
    }
    const placement = finalizePlacementResult(placementAnswers);
    const placementLabel = placement.label;

    await prisma.user.update({
      where: { id: userId },
      data: {
        placementLevel: placement.level,
        placementLabel,
      },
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
