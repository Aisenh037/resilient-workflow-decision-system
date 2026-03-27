import { PrismaClient, Rule, RuleOperator, RuleType } from '@prisma/client';
import { logger } from '@/lib/logger';
import {
  DecisionInput,
  RuleEvaluationResult,
  RuleOperator as RuleOperatorType,
  RuleType as RuleTypeType,
} from './types';

export interface RuleWithDetails extends Rule {}

export class RuleEngine {
  private prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  async loadRules(workflowId: string): Promise<RuleWithDetails[]> {
    logger.debug('Loading rules for workflow', { workflowId });

    const rules = await this.prisma.rule.findMany({
      where: {
        workflowId,
        isActive: true,
      },
      orderBy: {
        priority: 'asc',
      },
    });

    logger.info('Loaded rules', { workflowId, count: rules.length });
    return rules;
  }

  async evaluate(
    input: DecisionInput,
    rules: RuleWithDetails[]
  ): Promise<RuleEvaluationResult[]> {
    logger.debug('Starting rule evaluation', { 
      inputFields: Object.keys(input), 
      ruleCount: rules.length 
    });

    const results: RuleEvaluationResult[] = [];

    for (const rule of rules) {
      const result = await this.evaluateRule(input, rule);
      results.push(result);

      await this.logRuleExecution(rule.id, result);

      logger.debug('Rule evaluated', {
        ruleId: rule.id,
        ruleName: rule.name,
        passed: result.passed,
      });
    }

    return results;
  }

  private async evaluateRule(
    input: DecisionInput,
    rule: RuleWithDetails
  ): Promise<RuleEvaluationResult> {
    const inputValue = this.getNestedValue(input, rule.field);
    const ruleValue = rule.value;

    try {
      const passed = this.evaluateCondition(
        rule.type as RuleTypeType,
        inputValue,
        rule.operator as RuleOperatorType,
        ruleValue
      );

      return {
        ruleId: rule.id,
        ruleName: rule.name,
        passed,
        inputValue,
        outputValue: passed ? ruleValue : undefined,
        reason: passed
          ? `Rule '${rule.name}' passed: ${rule.field} ${rule.operator} ${JSON.stringify(ruleValue)}`
          : `Rule '${rule.name}' failed: ${rule.field} ${rule.operator} ${JSON.stringify(ruleValue)}, got ${inputValue}`,
      };
    } catch (error) {
      logger.error('Error evaluating rule', {
        ruleId: rule.id,
        error: error instanceof Error ? error.message : 'Unknown error',
      });

      return {
        ruleId: rule.id,
        ruleName: rule.name,
        passed: false,
        inputValue,
        reason: `Error evaluating rule: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }

  evaluateCondition(
    type: RuleTypeType,
    inputValue: unknown,
    operator: RuleOperatorType,
    ruleValue: unknown
  ): boolean {
    if (type === 'MANDATORY') {
      return inputValue !== undefined && inputValue !== null && inputValue !== '';
    }

    if (type === 'THRESHOLD' || type === 'CONDITIONAL') {
      return this.compareValues(inputValue, operator, ruleValue);
    }

    return false;
  }

  private compareValues(
    inputValue: unknown,
    operator: RuleOperatorType,
    ruleValue: unknown
  ): boolean {
    const inputNumeric = typeof inputValue === 'number' ? inputValue : parseFloat(String(inputValue));
    const ruleNumeric = typeof ruleValue === 'number' ? ruleValue : parseFloat(String(ruleValue));

    if (isNaN(inputNumeric) || isNaN(ruleNumeric)) {
      return this.compareStringValues(inputValue, operator, ruleValue);
    }

    switch (operator) {
      case 'EQUALS':
        return inputNumeric === ruleNumeric;
      case 'NOT_EQUALS':
        return inputNumeric !== ruleNumeric;
      case 'GREATER_THAN':
        return inputNumeric > ruleNumeric;
      case 'LESS_THAN':
        return inputNumeric < ruleNumeric;
      case 'GREATER_THAN_OR_EQUAL':
        return inputNumeric >= ruleNumeric;
      case 'LESS_THAN_OR_EQUAL':
        return inputNumeric <= ruleNumeric;
      case 'IN':
        if (Array.isArray(ruleValue)) {
          return ruleValue.includes(inputNumeric);
        }
        return false;
      case 'CONTAINS':
        return String(inputValue).includes(String(ruleValue));
      default:
        return false;
    }
  }

  private compareStringValues(
    inputValue: unknown,
    operator: RuleOperatorType,
    ruleValue: unknown
  ): boolean {
    const inputStr = String(inputValue ?? '');
    const ruleStr = String(ruleValue);

    switch (operator) {
      case 'EQUALS':
        return inputStr === ruleStr;
      case 'NOT_EQUALS':
        return inputStr !== ruleStr;
      case 'CONTAINS':
        return inputStr.includes(ruleStr);
      case 'IN':
        if (Array.isArray(ruleValue)) {
          return ruleValue.some((v) => String(v) === inputStr);
        }
        return false;
      default:
        return false;
    }
  }

  private getNestedValue(obj: Record<string, unknown>, path: string): unknown {
    const keys = path.split('.');
    let value: unknown = obj;

    for (const key of keys) {
      if (value === null || value === undefined) {
        return undefined;
      }
      if (typeof value === 'object') {
        value = (value as Record<string, unknown>)[key];
      } else {
        return undefined;
      }
    }

    return value;
  }

  private async logRuleExecution(
    ruleId: string,
    result: RuleEvaluationResult
  ): Promise<void> {
    logger.debug('Logging rule execution', {
      ruleId,
      passed: result.passed,
    });
  }

  determineDecision(results: RuleEvaluationResult[], defaultState: string = 'MANUAL_REVIEW'): {
    finalState: string;
    reason: string;
  } {
    const failedMandatory = results.find(
      (r) => r.reason?.includes('MANDATORY') && !r.passed
    );

    if (failedMandatory) {
      return {
        finalState: 'REJECTED',
        reason: failedMandatory.reason || 'Mandatory rule failed',
      };
    }

    const failedThreshold = results.filter((r) => !r.passed && r.reason?.includes('THRESHOLD'));
    
    if (failedThreshold.length > 0) {
      return {
        finalState: 'REJECTED',
        reason: failedThreshold.map((r) => r.reason).join('; '),
      };
    }

    const allPassed = results.every((r) => r.passed);

    if (allPassed && results.length > 0) {
      return {
        finalState: 'APPROVED',
        reason: 'All rules passed',
      };
    }

    return {
      finalState: defaultState,
      reason: 'Partial rules passed - manual review required',
    };
  }
}

export function createRuleEngine(prisma: PrismaClient): RuleEngine {
  return new RuleEngine(prisma);
}
