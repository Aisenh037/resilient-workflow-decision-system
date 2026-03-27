import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const rule = await prisma.rule.findUnique({
      where: { id },
      include: {
        workflow: {
          select: {
            id: true,
            name: true,
          },
        },
        executions: {
          take: 10,
          orderBy: { executedAt: 'desc' },
        },
      },
    });

    if (!rule) {
      return NextResponse.json(
        { error: `Rule not found: ${id}` },
        { status: 404 }
      );
    }

    return NextResponse.json(rule);
  } catch (error) {
    logger.error('Error fetching rule', {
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

    const { name, description, type, field, operator, value, priority, isActive, externalService } = body;

    const rule = await prisma.rule.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(description !== undefined && { description }),
        ...(type && { type }),
        ...(field && { field }),
        ...(operator && { operator }),
        ...(value !== undefined && { value: value as any }),
        ...(priority !== undefined && { priority }),
        ...(isActive !== undefined && { isActive }),
        ...(externalService !== undefined && { externalService }),
      },
    });

    logger.info('Rule updated', { ruleId: id });

    return NextResponse.json(rule);
  } catch (error) {
    logger.error('Error updating rule', {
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

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    await prisma.rule.update({
      where: { id },
      data: { isActive: false },
    });

    logger.info('Rule deactivated', { ruleId: id });

    return NextResponse.json({ message: 'Rule deactivated' });
  } catch (error) {
    logger.error('Error deactivating rule', {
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
