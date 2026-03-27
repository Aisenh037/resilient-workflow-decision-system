import { NextRequest, NextResponse } from 'next/server';
import { createWorkflowEngine } from '@/engine/workflowEngine';
import { logger } from '@/lib/logger';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const workflowEngine = createWorkflowEngine(
      (await import('@/lib/prisma')).prisma
    );

    const history = await workflowEngine.getRequestHistory(id);

    return NextResponse.json(history);
  } catch (error) {
    logger.error('Error fetching request history', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });

    const status = error instanceof Error && error.message.includes('not found')
      ? 404
      : 500;

    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status }
    );
  }
}
