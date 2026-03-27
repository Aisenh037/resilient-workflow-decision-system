import { NextRequest, NextResponse } from 'next/server';
import { createWorkflowEngine } from '@/engine/workflowEngine';
import { logger } from '@/lib/logger';
import { ManualReviewSchema } from '@/engine/types';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    const validation = ManualReviewSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          error: 'Validation failed',
          details: validation.error.issues,
        },
        { status: 400 }
      );
    }

    const { decision, reason } = validation.data;

    const workflowEngine = createWorkflowEngine(
      (await import('@/lib/prisma')).prisma
    );

    const result = await workflowEngine.manualReview(id, decision, reason);

    logger.info('Manual review completed', { requestId: id, decision });

    return NextResponse.json(result);
  } catch (error) {
    logger.error('Error processing manual review', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });

    const status = error instanceof Error && error.message.includes('not found')
      ? 404
      : 400;

    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status }
    );
  }
}
