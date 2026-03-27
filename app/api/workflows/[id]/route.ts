import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const workflow = await prisma.workflow.findUnique({
      where: { id },
      include: {
        states: {
          orderBy: { order: 'asc' },
        },
        transitions: true,
        rules: {
          where: { isActive: true },
          orderBy: { priority: 'asc' },
        },
        _count: {
          select: {
            requests: true,
          },
        },
      },
    });

    if (!workflow) {
      return NextResponse.json(
        { error: `Workflow not found: ${id}` },
        { status: 404 }
      );
    }

    return NextResponse.json(workflow);
  } catch (error) {
    logger.error('Error fetching workflow', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    const { name, description, isActive } = body;

    const workflow = await prisma.workflow.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(description !== undefined && { description }),
        ...(isActive !== undefined && { isActive }),
      },
    });

    logger.info('Workflow updated', { workflowId: id });

    return NextResponse.json(workflow);
  } catch (error) {
    logger.error('Error updating workflow', {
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
