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

    const result = await workflowEngine.getRequestResult(id);

    return NextResponse.json(result);
  } catch (error) {
    logger.error('Error fetching request', {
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
