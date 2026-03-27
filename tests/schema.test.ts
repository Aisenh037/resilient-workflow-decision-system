import { CreateRequestSchema, CreateWorkflowSchema, CreateRuleSchema } from '@/engine/types';

describe('Schema Validation', () => {
  describe('CreateRequestSchema', () => {
    it('should validate a valid request', () => {
      const validRequest = {
        workflowId: '123e4567-e89b-12d3-a456-426614174000',
        inputData: {
          name: 'John Doe',
          income: 50000,
        },
      };

      const result = CreateRequestSchema.safeParse(validRequest);
      expect(result.success).toBe(true);
    });

    it('should reject invalid UUID', () => {
      const invalidRequest = {
        workflowId: 'invalid-uuid',
        inputData: {
          name: 'John Doe',
        },
      };

      const result = CreateRequestSchema.safeParse(invalidRequest);
      expect(result.success).toBe(false);
    });

    it('should accept optional idempotencyKey', () => {
      const requestWithIdempotencyKey = {
        workflowId: '123e4567-e89b-12d3-a456-426614174000',
        inputData: {
          name: 'John Doe',
        },
        idempotencyKey: 'unique-key-123',
      };

      const result = CreateRequestSchema.safeParse(requestWithIdempotencyKey);
      expect(result.success).toBe(true);
    });

    it('should reject negative maxRetries', () => {
      const invalidRequest = {
        workflowId: '123e4567-e89b-12d3-a456-426614174000',
        inputData: {
          name: 'John Doe',
        },
        maxRetries: -1,
      };

      const result = CreateRequestSchema.safeParse(invalidRequest);
      expect(result.success).toBe(false);
    });

    it('should reject maxRetries > 10', () => {
      const invalidRequest = {
        workflowId: '123e4567-e89b-12d3-a456-426614174000',
        inputData: {
          name: 'John Doe',
        },
        maxRetries: 11,
      };

      const result = CreateRequestSchema.safeParse(invalidRequest);
      expect(result.success).toBe(false);
    });
  });

  describe('CreateWorkflowSchema', () => {
    it('should validate a valid workflow', () => {
      const validWorkflow = {
        name: 'Credit Approval',
        description: 'Workflow for credit decisions',
      };

      const result = CreateWorkflowSchema.safeParse(validWorkflow);
      expect(result.success).toBe(true);
    });

    it('should reject empty name', () => {
      const invalidWorkflow = {
        name: '',
      };

      const result = CreateWorkflowSchema.safeParse(invalidWorkflow);
      expect(result.success).toBe(false);
    });

    it('should reject name > 255 characters', () => {
      const invalidWorkflow = {
        name: 'a'.repeat(256),
      };

      const result = CreateWorkflowSchema.safeParse(invalidWorkflow);
      expect(result.success).toBe(false);
    });
  });

  describe('CreateRuleSchema', () => {
    it('should validate a valid rule', () => {
      const validRule = {
        workflowId: '123e4567-e89b-12d3-a456-426614174000',
        name: 'Income Check',
        type: 'THRESHOLD',
        field: 'income',
        operator: 'GREATER_THAN',
        value: 20000,
      };

      const result = CreateRuleSchema.safeParse(validRule);
      expect(result.success).toBe(true);
    });

    it('should reject invalid workflow UUID', () => {
      const invalidRule = {
        workflowId: 'invalid',
        name: 'Income Check',
        type: 'THRESHOLD',
        field: 'income',
        operator: 'GREATER_THAN',
        value: 20000,
      };

      const result = CreateRuleSchema.safeParse(invalidRule);
      expect(result.success).toBe(false);
    });

    it('should reject negative priority', () => {
      const invalidRule = {
        workflowId: '123e4567-e89b-12d3-a456-426614174000',
        name: 'Income Check',
        type: 'THRESHOLD',
        field: 'income',
        operator: 'GREATER_THAN',
        value: 20000,
        priority: -1,
      };

      const result = CreateRuleSchema.safeParse(invalidRule);
      expect(result.success).toBe(false);
    });
  });
});
