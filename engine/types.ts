import { z } from 'zod';

export const WorkflowState = {
  INIT: 'INIT',
  VALIDATION: 'VALIDATION',
  RULE_EVALUATION: 'RULE_EVALUATION',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  MANUAL_REVIEW: 'MANUAL_REVIEW',
  RETRY: 'RETRY',
  FAILED: 'FAILED',
} as const;

export type WorkflowState = typeof WorkflowState[keyof typeof WorkflowState];

export const RuleType = {
  MANDATORY: 'MANDATORY',
  THRESHOLD: 'THRESHOLD',
  CONDITIONAL: 'CONDITIONAL',
} as const;

export type RuleType = typeof RuleType[keyof typeof RuleType];

export const RuleOperator = {
  EQUALS: 'EQUALS',
  NOT_EQUALS: 'NOT_EQUALS',
  GREATER_THAN: 'GREATER_THAN',
  LESS_THAN: 'LESS_THAN',
  GREATER_THAN_OR_EQUAL: 'GREATER_THAN_OR_EQUAL',
  LESS_THAN_OR_EQUAL: 'LESS_THAN_OR_EQUAL',
  CONTAINS: 'CONTAINS',
  IN: 'IN',
} as const;

export type RuleOperator = typeof RuleOperator[keyof typeof RuleOperator];

export const TransitionType = {
  AUTO: 'AUTO',
  MANUAL: 'MANUAL',
} as const;

export type TransitionType = typeof TransitionType[keyof typeof TransitionType];

export interface DecisionInput {
  [key: string]: unknown;
}

export interface RuleCondition {
  field: string;
  operator: RuleOperator;
  value: unknown;
}

export interface Rule {
  id: string;
  workflowId: string;
  name: string;
  description?: string;
  type: RuleType;
  field: string;
  operator: RuleOperator;
  value: unknown;
  priority: number;
  isActive: boolean;
  externalService?: string;
}

export interface Transition {
  id: string;
  workflowId: string;
  fromState: WorkflowState;
  toState: WorkflowState;
  type: TransitionType;
  condition?: string;
  description?: string;
}

export interface Workflow {
  id: string;
  name: string;
  description?: string;
  version: number;
  isActive: boolean;
}

export interface RuleEvaluationResult {
  ruleId: string;
  ruleName: string;
  passed: boolean;
  inputValue?: unknown;
  outputValue?: unknown;
  reason?: string;
}

export interface DecisionResult {
  requestId: string;
  workflowId: string;
  finalState: WorkflowState;
  rulesTriggered: RuleEvaluationResult[];
  decisionReason: string;
  result?: unknown;
}

export interface DecisionExplanation {
  requestId: string;
  workflowId: string;
  inputSnapshot: DecisionInput;
  finalState: WorkflowState;
  stateHistory: Array<{
    fromState: WorkflowState;
    toState: WorkflowState;
    reason?: string;
    timestamp: Date;
  }>;
  rulesTriggered: RuleEvaluationResult[];
  decisionReason: string;
  result?: unknown;
}

export const CreateRequestSchema = z.object({
  workflowId: z.string().uuid(),
  inputData: z.record(z.string(), z.unknown()),
  idempotencyKey: z.string().optional(),
  maxRetries: z.number().min(0).max(10).optional(),
});

export type CreateRequestInput = z.infer<typeof CreateRequestSchema>;

export const CreateWorkflowSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().optional(),
  states: z.array(z.nativeEnum(WorkflowState)).optional(),
});

export type CreateWorkflowInput = z.infer<typeof CreateWorkflowSchema>;

export const CreateRuleSchema = z.object({
  workflowId: z.string().uuid(),
  name: z.string().min(1).max(255),
  description: z.string().optional(),
  type: z.nativeEnum(RuleType),
  field: z.string().min(1),
  operator: z.nativeEnum(RuleOperator),
  value: z.unknown(),
  priority: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
  externalService: z.string().optional(),
});

export type CreateRuleInput = z.infer<typeof CreateRuleSchema>;

export const TransitionSchema = z.object({
  workflowId: z.string().uuid(),
  fromState: z.nativeEnum(WorkflowState),
  toState: z.nativeEnum(WorkflowState),
  type: z.nativeEnum(TransitionType).optional(),
  condition: z.string().optional(),
  description: z.string().optional(),
});

export type TransitionInput = z.infer<typeof TransitionSchema>;

export const ManualReviewSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  reason: z.string().optional(),
});

export type ManualReviewInput = z.infer<typeof ManualReviewSchema>;
