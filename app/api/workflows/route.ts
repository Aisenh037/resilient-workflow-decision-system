import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';
import { CreateWorkflowSchema } from '@/engine/types';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const validation = CreateWorkflowSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          error: 'Validation failed',
          details: validation.error.issues,
        },
        { status: 400 }
      );
    }

    const { name, description } = validation.data;

    const workflow = await prisma.workflow.create({
      data: {
        name,
        description,
        isActive: true,
      },
    });

    await prisma.workflowStateModel.createMany({
      data: [
        { workflowId: workflow.id, name: 'INIT', isFinal: false, order: 0 },
        { workflowId: workflow.id, name: 'VALIDATION', isFinal: false, order: 1 },
        { workflowId: workflow.id, name: 'RULE_EVALUATION', isFinal: false, order: 2 },
        { workflowId: workflow.id, name: 'APPROVED', isFinal: true, order: 3 },
        { workflowId: workflow.id, name: 'REJECTED', isFinal: true, order: 4 },
        { workflowId: workflow.id, name: 'MANUAL_REVIEW', isFinal: false, order: 5 },
        { workflowId: workflow.id, name: 'RETRY', isFinal: false, order: 6 },
        { workflowId: workflow.id, name: 'FAILED', isFinal: true, order: 7 },
      ],
    });

    await prisma.transition.createMany({
      data: [
        { workflowId: workflow.id, fromState: 'INIT', toState: 'VALIDATION', type: 'AUTO' },
        { workflowId: workflow.id, fromState: 'VALIDATION', toState: 'RULE_EVALUATION', type: 'AUTO' },
        { workflowId: workflow.id, fromState: 'VALIDATION', toState: 'FAILED', type: 'AUTO' },
        { workflowId: workflow.id, fromState: 'RULE_EVALUATION', toState: 'APPROVED', type: 'AUTO' },
        { workflowId: workflow.id, fromState: 'RULE_EVALUATION', toState: 'REJECTED', type: 'AUTO' },
        { workflowId: workflow.id, fromState: 'RULE_EVALUATION', toState: 'MANUAL_REVIEW', type: 'AUTO' },
        { workflowId: workflow.id, fromState: 'MANUAL_REVIEW', toState: 'APPROVED', type: 'MANUAL' },
        { workflowId: workflow.id, fromState: 'MANUAL_REVIEW', toState: 'REJECTED', type: 'MANUAL' },
        { workflowId: workflow.id, fromState: 'RETRY', toState: 'INIT', type: 'AUTO' },
        { workflowId: workflow.id, fromState: 'RETRY', toState: 'FAILED', type: 'AUTO' },
      ],
    });

    logger.info('Workflow created', { workflowId: workflow.id, name });

    return NextResponse.json(workflow, { status: 201 });
  } catch (error) {
    logger.error('Error creating workflow', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const activeOnly = searchParams.get('active') === 'true';

    const where = activeOnly ? { isActive: true } : {};

    const workflows = await prisma.workflow.findMany({
      where,
      include: {
        _count: {
          select: {
            rules: true,
            requests: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json(workflows);
  } catch (error) {
    logger.error('Error fetching workflows', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
