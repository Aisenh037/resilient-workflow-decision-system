import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { createWorkflowEngine } from '@/engine/workflowEngine';
import { retryQueue } from '@/queue/retryQueue';
import { CreateRequestSchema } from '@/engine/types';
import { logger } from '@/lib/logger';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const validation = CreateRequestSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          error: 'Validation failed',
          details: validation.error.issues,
        },
        { status: 400 }
      );
    }

    const { workflowId, inputData, idempotencyKey, maxRetries } = validation.data;

    const workflow = await prisma.workflow.findUnique({
      where: { id: workflowId, isActive: true },
    });

    if (!workflow) {
      return NextResponse.json(
        { error: `Workflow not found or inactive: ${workflowId}` },
        { status: 404 }
      );
    }

    const workflowEngine = createWorkflowEngine(prisma);
    const { request: createdRequest, isExisting, existingResponse } =
      await workflowEngine.createRequest({
        workflowId,
        inputData,
        idempotencyKey,
        maxRetries,
      });

    if (isExisting) {
      return NextResponse.json(existingResponse, { status: 200 });
    }

    retryQueue.addJob(createdRequest.requestId, 'process');

    logger.info('Request accepted', { requestId: createdRequest.requestId });

    return NextResponse.json(
      {
        requestId: createdRequest.requestId,
        status: 'PROCESSING',
        message: 'Request accepted and queued for processing',
      },
      { status: 202 }
    );
  } catch (error) {
    logger.error('Error creating request', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });

    return NextResponse.json(
      {
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const workflowId = searchParams.get('workflowId');
    const state = searchParams.get('state');
    const limit = parseInt(searchParams.get('limit') || '50');
    const offset = parseInt(searchParams.get('offset') || '0');

    const where: any = {};
    if (workflowId) where.workflowId = workflowId;
    if (state) where.currentState = state;

    const [requests, total] = await Promise.all([
      prisma.request.findMany({
        where,
        include: {
          workflow: {
            select: {
              id: true,
              name: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: Math.min(limit, 100),
        skip: offset,
      }),
      prisma.request.count({ where }),
    ]);

    return NextResponse.json({
      data: requests.map((r) => ({
        requestId: r.requestId,
        workflowId: r.workflowId,
        workflowName: r.workflow.name,
        currentState: r.currentState,
        createdAt: r.createdAt,
        completedAt: r.completedAt,
      })),
      pagination: {
        total,
        limit,
        offset,
        hasMore: offset + requests.length < total,
      },
    });
  } catch (error) {
    logger.error('Error fetching requests', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
