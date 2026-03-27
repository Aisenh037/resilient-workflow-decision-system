# Configurable Workflow Decision Platform

A production-grade workflow decision engine built with Next.js App Router, PostgreSQL, and Prisma.

## Features

- **Configurable Workflows**: Define workflows, states, and transitions dynamically
- **Rules Engine**: Configurable rules with support for thresholds, mandatory checks, and conditionals
- **State Machine**: Deterministic state transitions with full lifecycle tracking
- **Audit & Explainability**: Complete audit trail with decision explanations
- **Idempotency**: Duplicate request prevention via idempotency keys
- **Retry Logic**: Exponential backoff with configurable retry limits
- **External Service Simulation**: Mock services with circuit breaker pattern

## Tech Stack

- **Framework**: Next.js 16 (App Router)
- **Language**: TypeScript
- **Database**: PostgreSQL via Prisma ORM
- **Validation**: Zod
- **Testing**: Jest + Supertest

## Getting Started

### Prerequisites

- Node.js 20+
- PostgreSQL 14+

### Setup

1. Clone the repository and install dependencies:

```bash
npm install
```

2. Set up environment variables:

```bash
# Update .env with your database URL
DATABASE_URL="postgresql://user:password@localhost:5432/decision_system?schema=public"
```

3. Generate Prisma client and push schema:

```bash
npm run db:generate
npm run db:push
```

4. Seed the database with sample workflows and rules:

```bash
npm run db:seed
```

5. Start the development server:

```bash
npm run dev
```

The application will be available at `http://localhost:3000`.

## API Endpoints

### Requests

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/requests` | Create a new decision request |
| GET | `/api/requests` | List requests (with filters) |
| GET | `/api/requests/:id` | Get request status |
| GET | `/api/requests/:id/history` | Get full lifecycle |
| GET | `/api/requests/:id/explain` | Get decision explanation |
| POST | `/api/requests/:id/review` | Submit manual review |

### Workflows

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/workflows` | Create a new workflow |
| GET | `/api/workflows` | List workflows |
| GET | `/api/workflows/:id` | Get workflow details |
| PUT | `/api/workflows/:id` | Update workflow |

### Rules

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/rules` | Create a new rule |
| GET | `/api/rules` | List rules |
| GET | `/api/rules/:id` | Get rule details |
| PUT | `/api/rules/:id` | Update rule |
| DELETE | `/api/rules/:id` | Deactivate rule |

## Example Usage

### Create a Credit Approval Request

```bash
curl -X POST http://localhost:3000/api/requests \
  -H "Content-Type: application/json" \
  -d '{
    "workflowId": "00000000-0000-0000-0000-000000000001",
    "inputData": {
      "name": "John Doe",
      "income": 75000,
      "creditScore": 780,
      "employmentStatus": "employed",
      "age": 35,
      "debtToIncomeRatio": 0.25
    }
  }'
```

### Get Request Status

```bash
curl http://localhost:3000/api/requests/{requestId}
```

### Get Decision Explanation

```bash
curl http://localhost:3000/api/requests/{requestId}/explain
```

### Submit Manual Review

```bash
curl -X POST http://localhost:3000/api/requests/{requestId}/review \
  -H "Content-Type: application/json" \
  -d '{
    "decision": "APPROVED",
    "reason": "Approved after manual review"
  }'
```

## Workflow States

```
INIT → VALIDATION → RULE_EVALUATION → APPROVED/REJECTED/MANUAL_REVIEW
                                    ↓
                                  FAILED
                                    ↓
                                   RETRY → (back to INIT)
```

## Architecture

See [ARCHITECTURE.md](./ARCHITECTURE.md) for detailed system design.

## Testing

Run unit tests:

```bash
npm test
```

## Project Structure

```
├── app/
│   ├── api/
│   │   ├── requests/      # Request endpoints
│   │   ├── workflows/     # Workflow CRUD
│   │   └── rules/         # Rule CRUD
│   ├── layout.tsx         # Root layout
│   └── page.tsx           # Dashboard
├── engine/
│   ├── ruleEngine.ts      # Rules evaluation
│   ├── workflowEngine.ts  # State management
│   ├── externalServices.ts # Mock services + circuit breaker
│   └── types.ts           # Type definitions
├── lib/
│   ├── prisma.ts          # Prisma client
│   └── logger.ts          # Structured logging
├── queue/
│   └── retryQueue.ts      # In-memory retry queue
├── prisma/
│   ├── schema.prisma       # Database schema
│   └── seed.ts             # Seed data
├── tests/
│   ├── ruleEngine.test.ts
│   ├── schema.test.ts
│   └── circuitBreaker.test.ts
└── ARCHITECTURE.md         # System design
```

## License

MIT
