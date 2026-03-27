import { RuleEngine } from '@/engine/ruleEngine';
import { Rule, RuleOperator, RuleType } from '@prisma/client';

const mockPrisma = {
  rule: {
    findMany: jest.fn(),
  },
} as any;

describe('RuleEngine', () => {
  let ruleEngine: RuleEngine;

  beforeEach(() => {
    ruleEngine = new RuleEngine(mockPrisma);
    jest.clearAllMocks();
  });

  describe('evaluateCondition', () => {
    it('should pass MANDATORY check for valid value', () => {
      const result = ruleEngine.evaluateCondition(
        'MANDATORY',
        'some value',
        'EQUALS',
        'some value'
      );
      expect(result).toBe(true);
    });

    it('should fail MANDATORY check for null value', () => {
      const result = ruleEngine.evaluateCondition(
        'MANDATORY',
        null,
        'EQUALS',
        'some value'
      );
      expect(result).toBe(false);
    });

    it('should fail MANDATORY check for undefined value', () => {
      const result = ruleEngine.evaluateCondition(
        'MANDATORY',
        undefined,
        'EQUALS',
        'some value'
      );
      expect(result).toBe(false);
    });

    it('should pass THRESHOLD check for GREATER_THAN', () => {
      const result = ruleEngine.evaluateCondition(
        'THRESHOLD',
        750,
        'GREATER_THAN',
        700
      );
      expect(result).toBe(true);
    });

    it('should fail THRESHOLD check for GREATER_THAN', () => {
      const result = ruleEngine.evaluateCondition(
        'THRESHOLD',
        650,
        'GREATER_THAN',
        700
      );
      expect(result).toBe(false);
    });

    it('should pass THRESHOLD check for LESS_THAN', () => {
      const result = ruleEngine.evaluateCondition(
        'THRESHOLD',
        0.3,
        'LESS_THAN',
        0.5
      );
      expect(result).toBe(true);
    });

    it('should pass THRESHOLD check for GREATER_THAN_OR_EQUAL', () => {
      const result = ruleEngine.evaluateCondition(
        'THRESHOLD',
        700,
        'GREATER_THAN_OR_EQUAL',
        700
      );
      expect(result).toBe(true);
    });

    it('should pass EQUALS check', () => {
      const result = ruleEngine.evaluateCondition(
        'CONDITIONAL',
        'employed',
        'EQUALS',
        'employed'
      );
      expect(result).toBe(true);
    });

    it('should pass NOT_EQUALS check', () => {
      const result = ruleEngine.evaluateCondition(
        'CONDITIONAL',
        'unemployed',
        'NOT_EQUALS',
        'employed'
      );
      expect(result).toBe(true);
    });

    it('should pass IN check', () => {
      const result = ruleEngine.evaluateCondition(
        'CONDITIONAL',
        'employed',
        'IN',
        ['employed', 'self-employed']
      );
      expect(result).toBe(true);
    });

    it('should fail IN check', () => {
      const result = ruleEngine.evaluateCondition(
        'CONDITIONAL',
        'unemployed',
        'IN',
        ['employed', 'self-employed']
      );
      expect(result).toBe(false);
    });

    it('should pass CONTAINS check', () => {
      const result = ruleEngine.evaluateCondition(
        'CONDITIONAL',
        'John Smith',
        'CONTAINS',
        'John'
      );
      expect(result).toBe(true);
    });

    it('should handle string comparison with numbers', () => {
      const result = ruleEngine.evaluateCondition(
        'THRESHOLD',
        '750',
        'GREATER_THAN',
        '700'
      );
      expect(result).toBe(true);
    });
  });

  describe('loadRules', () => {
    it('should load active rules for a workflow', async () => {
      const mockRules: Partial<Rule>[] = [
        {
          id: '1',
          workflowId: 'wf-1',
          name: 'Test Rule',
          type: 'THRESHOLD' as RuleType,
          field: 'income',
          operator: 'GREATER_THAN' as RuleOperator,
          value: 20000,
          priority: 1,
          isActive: true,
        },
      ];

      mockPrisma.rule.findMany.mockResolvedValue(mockRules);

      const rules = await ruleEngine.loadRules('wf-1');

      expect(mockPrisma.rule.findMany).toHaveBeenCalledWith({
        where: {
          workflowId: 'wf-1',
          isActive: true,
        },
        orderBy: {
          priority: 'asc',
        },
      });

      expect(rules).toHaveLength(1);
    });
  });

  describe('determineDecision', () => {
    it('should return APPROVED when all rules pass', () => {
      const results = [
        { ruleId: '1', ruleName: 'Rule 1', passed: true },
        { ruleId: '2', ruleName: 'Rule 2', passed: true },
      ];

      const decision = ruleEngine.determineDecision(results);

      expect(decision.finalState).toBe('APPROVED');
    });

    it('should return REJECTED when mandatory rule fails', () => {
      const results = [
        { ruleId: '1', ruleName: 'Employment Check', passed: false, reason: 'MANDATORY' },
      ];

      const decision = ruleEngine.determineDecision(results);

      expect(decision.finalState).toBe('REJECTED');
    });

    it('should return REJECTED when threshold rule fails', () => {
      const results = [
        { ruleId: '1', ruleName: 'Credit Score', passed: false, reason: 'THRESHOLD' },
      ];

      const decision = ruleEngine.determineDecision(results);

      expect(decision.finalState).toBe('REJECTED');
    });

    it('should return MANUAL_REVIEW when some rules fail', () => {
      const results = [
        { ruleId: '1', ruleName: 'Rule 1', passed: true },
        { ruleId: '2', ruleName: 'Rule 2', passed: false },
      ];

      const decision = ruleEngine.determineDecision(results);

      expect(decision.finalState).toBe('MANUAL_REVIEW');
    });

    it('should return MANUAL_REVIEW for custom default state', () => {
      const results = [
        { ruleId: '1', ruleName: 'Rule 1', passed: true },
      ];

      const decision = ruleEngine.determineDecision(results, 'REJECTED');

      expect(decision.finalState).toBe('REJECTED');
    });
  });
});
