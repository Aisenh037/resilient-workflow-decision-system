import { PrismaClient, WorkflowState } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { logger } from '@/lib/logger';
import { RuleEngine } from './ruleEngine';
import {
  DecisionInput,
  DecisionResult,
  CreateRequestInput,
  WorkflowState as WorkflowStateType,
} from './types';

const INITIAL_STATE: WorkflowStateType = 'INIT';
const VALIDATION_STATE: WorkflowStateType = 'VALIDATION';
const RULE_EVALUATION_STATE: WorkflowStateType = 'RULE_EVALUATION';

export class WorkflowEngine {
  private prisma: PrismaClient;
  private ruleEngine: RuleEngine;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
    this.ruleEngine = new RuleEngine(prisma);
  }

  async createRequest(input: CreateRequestInput): Promise<{
    request: any;
    isExisting: boolean;
    existingResponse?: any;
  }> {
    const { workflowId, inputData, idempotencyKey, maxRetries } = input;

    if (idempotencyKey) {
      const existing = await this.prisma.idempotencyKey.findUnique({
        where: { key: idempotencyKey },
      });

      if (existing) {
        const request = await this.prisma.request.findUnique({
          where: { id: existing.requestId },
          include: { workflow: true },
        });

        if (request) {
          logger.info('Returning existing response for idempotent request', {
            idempotencyKey,
            requestId: request.requestId,
          });

          return {
            request,
            isExisting: true,
            existingResponse: existing.responseBody,
          };
        }
      }
    }

    const workflow = await this.prisma.workflow.findUnique({
      where: { id: workflowId, isActive: true },
    });

    if (!workflow) {
      throw new Error(`Workflow not found or inactive: ${workflowId}`);
    }

    const requestId = uuidv4();

    const request = await this.prisma.request.create({
      data: {
        requestId,
        workflowId,
        inputData: inputData as any,
        currentState: INITIAL_STATE,
        maxRetries: maxRetries ?? 3,
        idempotencyKey,
      },
    });

    await this.addStateHistory(
      request.id,
      null,
      INITIAL_STATE,
      'Request created'
    );

    await this.addAuditLog(request.id, 'REQUEST_CREATED', 'Request', request.id, null, {
      requestId,
      workflowId,
      idempotencyKey,
    });

    if (idempotencyKey) {
      const expiresAt = new Date();
      expiresAt.setHours(expiresAt.getHours() + 24);

      await this.prisma.idempotencyKey.create({
        data: {
          key: idempotencyKey,
          requestId: request.id,
          responseStatus: 202,
          responseBody: {
            requestId: request.requestId,
            status: 'PROCESSING',
            message: 'Request accepted and queued for processing',
          },
          expiresAt,
        },
      });
    }

    logger.info('Request created', { requestId, workflowId });

    return {
      request,
      isExisting: false,
    };
  }

  async processRequest(requestId: string): Promise<any> {
    const request = await this.prisma.request.findUnique({
      where: { requestId },
      include: {
        workflow: {
          include: {
            rules: {
              where: { isActive: true },
              orderBy: { priority: 'asc' },
            },
          },
        },
      },
    });

    if (!request) {
      throw new Error(`Request not found: ${requestId}`);
    }

    logger.info('Processing request', { requestId, currentState: request.currentState });

    try {
      switch (request.currentState) {
        case 'INIT':
          await this.transitionToState(request, VALIDATION_STATE, 'Validation started');
          return this.processRequest(requestId);

        case 'VALIDATION':
          const validationResult = await this.validateInput(request.inputData as Record<string, unknown>);
          if (!validationResult.valid) {
            await this.transitionToState(request, 'FAILED', validationResult.reason || 'Validation failed');
            return this.getRequestResult(request.requestId);
          }
          await this.transitionToState(request, RULE_EVALUATION_STATE, 'Validation passed');
          return this.processRequest(requestId);

        case 'RULE_EVALUATION':
          const evaluationResult = await this.evaluateRules(request);
          
          await this.prisma.request.update({
            where: { id: request.id },
            data: {
              result: evaluationResult.result as any,
              decisionReason: evaluationResult.decisionReason,
            },
          });

          await this.transitionToState(
            request,
            evaluationResult.finalState as WorkflowStateType,
            evaluationResult.decisionReason
          );

          if (evaluationResult.finalState === 'APPROVED' || evaluationResult.finalState === 'REJECTED') {
            await this.prisma.request.update({
              where: { id: request.id },
              data: {
                completedAt: new Date(),
              },
            });
          }

          return this.getRequestResult(request.requestId);

        case 'APPROVED':
        case 'REJECTED':
        case 'MANUAL_REVIEW':
          return this.getRequestResult(request.requestId);

        case 'FAILED':
          return this.getRequestResult(request.requestId);

        default:
          logger.warn('Unknown state', { requestId, state: request.currentState });
          return this.getRequestResult(request.requestId);
      }
    } catch (error) {
      logger.error('Error processing request', {
        requestId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });

      await this.handleError(request, error);
      throw error;
    }
  }

  private async validateInput(inputData: Record<string, unknown>): Promise<{
    valid: boolean;
    reason?: string;
  }> {
    if (!inputData || typeof inputData !== 'object') {
      return { valid: false, reason: 'Input data must be an object' };
    }

    if (Object.keys(inputData).length === 0) {
      return { valid: false, reason: 'Input data cannot be empty' };
    }

    return { valid: true };
  }

  private async evaluateRules(request: any): Promise<DecisionResult> {
    const rules = request.workflow.rules;
    const inputData = request.inputData as DecisionInput;

    const ruleResults = await this.ruleEngine.evaluate(inputData, rules);

    for (const result of ruleResults) {
      await this.prisma.ruleExecutionLog.create({
        data: {
          requestId: request.id,
          ruleId: result.ruleId,
          passed: result.passed,
          inputValue: result.inputValue as any,
          outputValue: result.outputValue as any,
          reason: result.reason,
        },
      });
    }

    const { finalState, reason } = this.ruleEngine.determineDecision(ruleResults);

    return {
      requestId: request.requestId,
      workflowId: request.workflowId,
      finalState: finalState as WorkflowStateType,
      rulesTriggered: ruleResults,
      decisionReason: reason,
    };
  }

  private async transitionToState(
    request: any,
    newState: WorkflowStateType,
    reason?: string
  ): Promise<void> {
    const previousState = request.currentState;

    await this.prisma.request.update({
      where: { id: request.id },
      data: { currentState: newState as any },
    });

    await this.addStateHistory(request.id, previousState, newState, reason);

    await this.addAuditLog(
      request.id,
      'STATE_TRANSITION',
      'Request',
      request.id,
      { previousState, newState, reason },
      { previousState, newState, reason }
    );

    logger.info('State transitioned', {
      requestId: request.requestId,
      from: previousState,
      to: newState,
      reason,
    });
  }

  private async addStateHistory(
    requestId: string,
    fromState: string | null,
    toState: string,
    reason?: string
  ): Promise<void> {
    await this.prisma.requestStateHistory.create({
      data: {
        requestId,
        fromState: fromState as WorkflowState,
        toState: toState as WorkflowState,
        reason,
      },
    });
  }

  private async addAuditLog(
    requestId: string,
    action: string,
    entityType: string,
    entityId: string,
    previousValue?: any,
    newValue?: any
  ): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        requestId,
        action,
        entityType,
        entityId,
        previousValue: previousValue as any,
        newValue: newValue as any,
      },
    });
  }

  private async handleError(request: any, error: unknown): Promise<void> {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';

    if (request.retryCount < request.maxRetries) {
      await this.prisma.request.update({
        where: { id: request.id },
        data: {
          currentState: 'RETRY' as any,
          retryCount: request.retryCount + 1,
          errorMessage,
        },
      });

      await this.addStateHistory(
        request.id,
        request.currentState,
        'RETRY',
        `Retry ${request.retryCount + 1}/${request.maxRetries}: ${errorMessage}`
      );
    } else {
      await this.transitionToState(request, 'FAILED', `Max retries exceeded: ${errorMessage}`);
    }
  }

  async getRequestResult(requestId: string): Promise<any> {
    const request = await this.prisma.request.findUnique({
      where: { requestId },
      include: {
        workflow: true,
      },
    });

    if (!request) {
      throw new Error(`Request not found: ${requestId}`);
    }

    return {
      requestId: request.requestId,
      workflowId: request.workflowId,
      workflowName: request.workflow.name,
      currentState: request.currentState,
      result: request.result,
      decisionReason: request.decisionReason,
      retryCount: request.retryCount,
      maxRetries: request.maxRetries,
      errorMessage: request.errorMessage,
      createdAt: request.createdAt,
      updatedAt: request.updatedAt,
      completedAt: request.completedAt,
    };
  }

  async getRequestHistory(requestId: string): Promise<any> {
    const request = await this.prisma.request.findUnique({
      where: { requestId },
      include: {
        history: {
          orderBy: { timestamp: 'asc' },
        },
        ruleExecutions: {
          include: {
            rule: true,
          },
          orderBy: { executedAt: 'asc' },
        },
        auditLogs: {
          orderBy: { timestamp: 'asc' },
        },
      },
    });

    if (!request) {
      throw new Error(`Request not found: ${requestId}`);
    }

    return {
      requestId: request.requestId,
      currentState: request.currentState,
      history: request.history,
      ruleExecutions: request.ruleExecutions,
      auditLogs: request.auditLogs,
    };
  }

  async manualReview(requestId: string, decision: 'APPROVED' | 'REJECTED', reason?: string): Promise<any> {
    const request = await this.prisma.request.findUnique({
      where: { requestId },
    });

    if (!request) {
      throw new Error(`Request not found: ${requestId}`);
    }

    if (request.currentState !== 'MANUAL_REVIEW') {
      throw new Error(`Request is not in MANUAL_REVIEW state. Current state: ${request.currentState}`);
    }

    await this.transitionToState(request, decision, reason || `Manual ${decision.toLowerCase()}`);

    await this.prisma.request.update({
      where: { id: request.id },
      data: {
        decisionReason: reason || `Manual ${decision.toLowerCase()}`,
        completedAt: new Date(),
      },
    });

    return this.getRequestResult(requestId);
  }

  async retryRequest(requestId: string): Promise<any> {
    const request = await this.prisma.request.findUnique({
      where: { requestId },
    });

    if (!request) {
      throw new Error(`Request not found: ${requestId}`);
    }

    if (request.currentState !== 'RETRY') {
      throw new Error(`Request is not in RETRY state. Current state: ${request.currentState}`);
    }

    await this.transitionToState(request, INITIAL_STATE, 'Retrying request');
    return this.processRequest(requestId);
  }
}

export function createWorkflowEngine(prisma: PrismaClient): WorkflowEngine {
  return new WorkflowEngine(prisma);
}
