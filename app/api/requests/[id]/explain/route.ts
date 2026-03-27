import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';
import { DecisionExplanation } from '@/engine/types';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const requestData = await prisma.request.findUnique({
      where: { requestId: id },
      include: {
        workflow: true,
        history: {
          orderBy: { timestamp: 'asc' },
        },
        ruleExecutions: {
          include: {
            rule: true,
          },
          orderBy: { executedAt: 'asc' },
        },
      },
    });

    if (!requestData) {
      return NextResponse.json(
        { error: `Request not found: ${id}` },
        { status: 404 }
      );
    }

    const explanation: DecisionExplanation = {
      requestId: requestData.requestId,
      workflowId: requestData.workflowId,
      inputSnapshot: requestData.inputData as Record<string, unknown>,
      finalState: requestData.currentState,
      stateHistory: requestData.history.map((h) => ({
        fromState: h.fromState,
        toState: h.toState,
        reason: h.reason || undefined,
        timestamp: h.timestamp,
      })),
      rulesTriggered: requestData.ruleExecutions.map((re) => ({
        ruleId: re.ruleId,
        ruleName: re.rule.name,
        passed: re.passed,
        inputValue: re.inputValue,
        outputValue: re.outputValue,
        reason: re.reason || undefined,
      })),
      decisionReason: requestData.decisionReason || 'No decision reason recorded',
      result: requestData.result,
    };

    return NextResponse.json(explanation);
  } catch (error) {
    logger.error('Error generating explanation', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });

    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
