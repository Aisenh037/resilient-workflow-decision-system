import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';
import { CreateRuleSchema } from '@/engine/types';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const validation = CreateRuleSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          error: 'Validation failed',
          details: validation.error.issues,
        },
        { status: 400 }
      );
    }

    const { workflowId, name, description, type, field, operator, value, priority, isActive, externalService } = validation.data;

    const workflow = await prisma.workflow.findUnique({
      where: { id: workflowId },
    });

    if (!workflow) {
      return NextResponse.json(
        { error: `Workflow not found: ${workflowId}` },
        { status: 404 }
      );
    }

    const rule = await prisma.rule.create({
      data: {
        workflowId,
        name,
        description,
        type,
        field,
        operator,
        value: value as any,
        priority: priority ?? 0,
        isActive: isActive ?? true,
        externalService,
      },
    });

    logger.info('Rule created', { ruleId: rule.id, name, workflowId });

    return NextResponse.json(rule, { status: 201 });
  } catch (error) {
    logger.error('Error creating rule', {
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
    const workflowId = searchParams.get('workflowId');
    const activeOnly = searchParams.get('active') === 'true';

    const where: any = {};
    if (workflowId) where.workflowId = workflowId;
    if (activeOnly) where.isActive = true;

    const rules = await prisma.rule.findMany({
      where,
      include: {
        workflow: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }],
    });

    return NextResponse.json(rules);
  } catch (error) {
    logger.error('Error fetching rules', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
