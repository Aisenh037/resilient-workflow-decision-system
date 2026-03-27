import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Starting seed...');

  const creditWorkflow = await prisma.workflow.upsert({
    where: { id: '00000000-0000-0000-0000-000000000001' },
    update: {},
    create: {
      id: '00000000-0000-0000-0000-000000000001',
      name: 'Credit Approval Workflow',
      description: 'Workflow for credit application decisions',
      isActive: true,
    },
  });

  console.log('Created workflow:', creditWorkflow.name);

  const states = [
    { workflowId: creditWorkflow.id, name: 'INIT' as const, isFinal: false, order: 0 },
    { workflowId: creditWorkflow.id, name: 'VALIDATION' as const, isFinal: false, order: 1 },
    { workflowId: creditWorkflow.id, name: 'RULE_EVALUATION' as const, isFinal: false, order: 2 },
    { workflowId: creditWorkflow.id, name: 'APPROVED' as const, isFinal: true, order: 3 },
    { workflowId: creditWorkflow.id, name: 'REJECTED' as const, isFinal: true, order: 4 },
    { workflowId: creditWorkflow.id, name: 'MANUAL_REVIEW' as const, isFinal: false, order: 5 },
    { workflowId: creditWorkflow.id, name: 'RETRY' as const, isFinal: false, order: 6 },
    { workflowId: creditWorkflow.id, name: 'FAILED' as const, isFinal: true, order: 7 },
  ];

  for (const state of states) {
    await prisma.workflowStateModel.upsert({
      where: {
        workflowId_name: {
          workflowId: state.workflowId,
          name: state.name,
        },
      },
      update: {},
      create: state,
    });
  }

  console.log('Created workflow states');

  const transitions = [
    { workflowId: creditWorkflow.id, fromState: 'INIT' as const, toState: 'VALIDATION' as const, type: 'AUTO' as const },
    { workflowId: creditWorkflow.id, fromState: 'VALIDATION' as const, toState: 'RULE_EVALUATION' as const, type: 'AUTO' as const },
    { workflowId: creditWorkflow.id, fromState: 'VALIDATION' as const, toState: 'FAILED' as const, type: 'AUTO' as const },
    { workflowId: creditWorkflow.id, fromState: 'RULE_EVALUATION' as const, toState: 'APPROVED' as const, type: 'AUTO' as const },
    { workflowId: creditWorkflow.id, fromState: 'RULE_EVALUATION' as const, toState: 'REJECTED' as const, type: 'AUTO' as const },
    { workflowId: creditWorkflow.id, fromState: 'RULE_EVALUATION' as const, toState: 'MANUAL_REVIEW' as const, type: 'AUTO' as const },
    { workflowId: creditWorkflow.id, fromState: 'MANUAL_REVIEW' as const, toState: 'APPROVED' as const, type: 'MANUAL' as const },
    { workflowId: creditWorkflow.id, fromState: 'MANUAL_REVIEW' as const, toState: 'REJECTED' as const, type: 'MANUAL' as const },
    { workflowId: creditWorkflow.id, fromState: 'RETRY' as const, toState: 'INIT' as const, type: 'AUTO' as const },
    { workflowId: creditWorkflow.id, fromState: 'RETRY' as const, toState: 'FAILED' as const, type: 'AUTO' as const },
  ];

  for (const transition of transitions) {
    await prisma.transition.upsert({
      where: {
        workflowId_fromState_toState: {
          workflowId: transition.workflowId,
          fromState: transition.fromState,
          toState: transition.toState,
        },
      },
      update: {},
      create: transition,
    });
  }

  console.log('Created transitions');

  const rules = [
    {
      workflowId: creditWorkflow.id,
      name: 'Income Minimum Check',
      description: 'Ensure income is above minimum threshold',
      type: 'THRESHOLD' as const,
      field: 'income',
      operator: 'GREATER_THAN_OR_EQUAL' as const,
      value: 20000,
      priority: 1,
      isActive: true,
    },
    {
      workflowId: creditWorkflow.id,
      name: 'Credit Score Excellent',
      description: 'Approve if credit score is excellent (750+)',
      type: 'THRESHOLD' as const,
      field: 'creditScore',
      operator: 'GREATER_THAN_OR_EQUAL' as const,
      value: 750,
      priority: 2,
      isActive: true,
    },
    {
      workflowId: creditWorkflow.id,
      name: 'Credit Score Good',
      description: 'Manual review if credit score is good (650-749)',
      type: 'THRESHOLD' as const,
      field: 'creditScore',
      operator: 'GREATER_THAN_OR_EQUAL' as const,
      value: 650,
      priority: 3,
      isActive: true,
    },
    {
      workflowId: creditWorkflow.id,
      name: 'Credit Score Poor',
      description: 'Reject if credit score is below 550',
      type: 'THRESHOLD' as const,
      field: 'creditScore',
      operator: 'LESS_THAN' as const,
      value: 550,
      priority: 4,
      isActive: true,
    },
    {
      workflowId: creditWorkflow.id,
      name: 'Employment Required',
      description: 'Applicant must be employed',
      type: 'MANDATORY' as const,
      field: 'employmentStatus',
      operator: 'EQUALS' as const,
      value: 'employed',
      priority: 5,
      isActive: true,
    },
    {
      workflowId: creditWorkflow.id,
      name: 'Age Minimum',
      description: 'Applicant must be at least 18 years old',
      type: 'THRESHOLD' as const,
      field: 'age',
      operator: 'GREATER_THAN_OR_EQUAL' as const,
      value: 18,
      priority: 6,
      isActive: true,
    },
    {
      workflowId: creditWorkflow.id,
      name: 'Debt to Income Ratio',
      description: 'Reject if DTI is too high',
      type: 'THRESHOLD' as const,
      field: 'debtToIncomeRatio',
      operator: 'LESS_THAN' as const,
      value: 0.43,
      priority: 7,
      isActive: true,
    },
  ];

  for (const rule of rules) {
    const existingRule = await prisma.rule.findFirst({
      where: {
        workflowId: rule.workflowId,
        name: rule.name,
      },
    });

    if (!existingRule) {
      await prisma.rule.create({
        data: rule,
      });
    }
  }

  console.log('Created rules');

  const loanWorkflow = await prisma.workflow.upsert({
    where: { id: '00000000-0000-0000-0000-000000000002' },
    update: {},
    create: {
      id: '00000000-0000-0000-0000-000000000002',
      name: 'Loan Application Workflow',
      description: 'Workflow for loan application decisions',
      isActive: true,
    },
  });

  for (const state of states) {
    await prisma.workflowStateModel.upsert({
      where: {
        workflowId_name: {
          workflowId: loanWorkflow.id,
          name: state.name,
        },
      },
      update: {},
      create: { ...state, workflowId: loanWorkflow.id },
    });
  }

  for (const transition of transitions) {
    await prisma.transition.upsert({
      where: {
        workflowId_fromState_toState: {
          workflowId: loanWorkflow.id,
          fromState: transition.fromState,
          toState: transition.toState,
        },
      },
      update: {},
      create: { ...transition, workflowId: loanWorkflow.id },
    });
  }

  const loanRules = [
    {
      workflowId: loanWorkflow.id,
      name: 'Loan Amount Maximum',
      description: 'Loan amount must not exceed maximum',
      type: 'THRESHOLD' as const,
      field: 'loanAmount',
      operator: 'LESS_THAN_OR_EQUAL' as const,
      value: 500000,
      priority: 1,
      isActive: true,
    },
    {
      workflowId: loanWorkflow.id,
      name: 'Credit Score Minimum',
      description: 'Minimum credit score requirement',
      type: 'THRESHOLD' as const,
      field: 'creditScore',
      operator: 'GREATER_THAN_OR_EQUAL' as const,
      value: 620,
      priority: 2,
      isActive: true,
    },
    {
      workflowId: loanWorkflow.id,
      name: 'Employment Verification',
      description: 'Employment status must be verified',
      type: 'MANDATORY' as const,
      field: 'employmentVerified',
      operator: 'EQUALS' as const,
      value: true,
      priority: 3,
      isActive: true,
    },
  ];

  for (const rule of loanRules) {
    const existingRule = await prisma.rule.findFirst({
      where: {
        workflowId: rule.workflowId,
        name: rule.name,
      },
    });

    if (!existingRule) {
      await prisma.rule.create({
        data: rule,
      });
    }
  }

  console.log('Created loan workflow and rules');

  await prisma.externalServiceConfig.upsert({
    where: { name: 'credit_score' },
    update: {},
    create: {
      name: 'credit_score',
      baseUrl: 'https://api.creditbureau.mock/v1',
      timeoutMs: 5000,
      isEnabled: true,
      circuitBreakerThreshold: 5,
    },
  });

  await prisma.externalServiceConfig.upsert({
    where: { name: 'document_verification' },
    update: {},
    create: {
      name: 'document_verification',
      baseUrl: 'https://api.docverify.mock/v1',
      timeoutMs: 5000,
      isEnabled: true,
      circuitBreakerThreshold: 5,
    },
  });

  console.log('Created external service configs');
  console.log('Seed completed successfully!');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
