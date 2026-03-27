# Configurable Workflow Decision Platform - Architecture

## 1. High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           CLIENT APPLICATIONS                                │
│              (Mobile, Web, External Services, Webhooks)                     │
└─────────────────────────────────┬───────────────────────────────────────────┘
                                  │
                                  ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                              API GATEWAY LAYER                               │
│                         Next.js Route Handlers                               │
│    ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐       │
│    │  Requests   │  │  Workflows  │  │    Rules    │  │   Explain   │       │
│    │    API      │  │    API      │  │    API      │  │    API      │       │
│    └─────────────┘  └─────────────┘  └─────────────┘  └─────────────┘       │
└─────────────────────────────────┬───────────────────────────────────────────┘
                                  │
                                  ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           ORCHESTRATION LAYER                               │
│  ┌─────────────────────────┐  ┌────────────────────────────────────────┐   │
│  │    Workflow Engine       │  │         Rule Engine                    │   │
│  │  - State transitions     │  │  - Load rules from config              │   │
│  │  - Lifecycle management  │  │  - Evaluate conditions                 │   │
│  │  - Retry orchestration    │  │  - Branch decision logic               │   │
│  └─────────────────────────┘  └────────────────────────────────────────┘   │
└─────────────────────────────────┬───────────────────────────────────────────┘
                                  │
          ┌───────────────────────┼───────────────────────┐
          ▼                       ▼                       ▼
┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐
│   QUEUE SYSTEM   │  │  DATABASE (PG)  │  │ EXTERNAL SVCS   │
│   (Redis-based)  │  │    (Prisma)     │  │ (Mock Credit,   │
│                  │  │                  │  │  Document API)  │
│ - Retry jobs     │  │ - Requests      │  │                  │
│ - Async tasks    │  │ - Workflows     │  │                  │
└──────────────────┘  │ - States        │  └──────────────────┘
                       │ - Rules         │
                       │ - Audit Logs    │
                       └──────────────────┘
```

## 2. Data Flow

### 2.1 Request Processing Flow

```
┌──────────────┐     ┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│    Client    │────▶│  Validate   │────▶│  Idempotent  │────▶│   Persist    │
│   Request    │     │   (Zod)     │     │    Check     │     │   Request    │
└──────────────┘     └──────────────┘     └──────────────┘     └──────────────┘
                                                                    │
                              ┌─────────────────────────────────────┘
                              ▼
                       ┌──────────────┐
                       │  Workflow    │
                       │   Engine     │
                       └──────┬───────┘
                              │
         ┌────────────────────┼────────────────────┐
         │                    │                    │
         ▼                    ▼                    ▼
  ┌──────────────┐     ┌──────────────┐     ┌──────────────┐
  │  VALIDATION  │     │ RULE_EVAL    │     │    ERROR      │
  │   STAGE      │     │   STAGE      │     │   HANDLING    │
  └──────┬───────┘     └──────┬───────┘     └──────┬───────┘
         │                    │                    │
         └────────────────────┼────────────────────┘
                              ▼
                       ┌──────────────┐
                       │    Audit     │
                       │    Log       │
                       └──────────────┘
                              │
         ┌────────────────────┼────────────────────┐
         ▼                    ▼                    ▼
  ┌──────────────┐     ┌──────────────┐     ┌──────────────┐
  │   APPROVED   │     │   REJECTED   │     │ MANUAL_REVIEW│
  └──────────────┘     └──────────────┘     └──────────────┘
```

### 2.2 State Machine Transitions

```
                    ┌─────────────┐
                    │    INIT     │
                    └──────┬──────┘
                           │ (auto)
                           ▼
                    ┌─────────────┐
                    │ VALIDATION  │──────▶ [Invalid] ──▶ FAILED
                    └──────┬──────┘
                           │ (valid)
                           ▼
                    ┌─────────────┐
                    │RULE_EVAL    │
                    └──────┬──────┘
                           │
         ┌─────────────────┼─────────────────┐
         │                 │                 │
         ▼                 ▼                 ▼
   ┌──────────┐     ┌──────────┐     ┌─────────────┐
   │ APPROVED │     │ REJECTED │     │MANUAL_REVIEW│
   └──────────┘     └──────────┘     └──────┬──────┘
                                            │ (manual)
                                            ▼
                                    ┌─────────────┐
                                    │ APPROVED/   │
                                    │ REJECTED    │
                                    └─────────────┘
```

## 3. Component Breakdown

### 3.1 API Layer (`/app/api/`)

| Component | Responsibility | Public Interface |
|-----------|---------------|------------------|
| Request API | Submit new decisions, get status | POST/GET /api/requests |
| History API | Retrieve lifecycle | GET /api/requests/:id/history |
| Explain API | Decision explanation | GET /api/requests/:id/explain |
| Workflow API | CRUD workflows | POST/PUT/GET /api/workflows |
| Rules API | CRUD rules | POST/GET /api/rules |

### 3.2 Rule Engine (`/engine/ruleEngine.ts`)

**Responsibilities:**
- Load rules from database configuration
- Evaluate rule conditions against input data
- Support multiple condition types (threshold, mandatory, conditional)
- Return rule execution results with pass/fail status

**Key Functions:**
```typescript
interface RuleEngine {
  loadRules(workflowId: string): Promise<Rule[]>
  evaluate(input: DecisionInput, rules: Rule[]): RuleEvaluationResult
  evaluateCondition(condition: RuleCondition, data: Record<string, any>): boolean
}
```

### 3.3 Workflow Engine (`/engine/workflowEngine.ts`)

**Responsibilities:**
- Manage state transitions
- Execute workflow stages in sequence
- Handle retry logic with exponential backoff
- Persist state changes atomically

**Key Functions:**
```typescript
interface WorkflowEngine {
  createRequest(workflowId: string, input: any, idempotencyKey?: string): Promise<Request>
  processStage(requestId: string): Promise<Request>
  transitionToState(requestId: string, newState: WorkflowState): Promise<Request>
  scheduleRetry(requestId: string, error?: string): Promise<void>
  failRequest(requestId: string, reason: string): Promise<Request>
}
```

### 3.4 Persistence Layer (`/db/`)

**Database:** PostgreSQL via Prisma ORM

**Key Models:**
- `Request`: Main decision request entity
- `Workflow`: Workflow configuration
- `WorkflowState`: Available states in a workflow
- `Transition`: State transition rules
- `Rule`: Decision rules
- `RuleExecutionLog`: Rule execution audit
- `AuditLog`: General audit trail
- `IdempotencyKey`: Idempotency tracking

### 3.5 Queue System (`/queue/`)

**Implementation:** Redis-based queue (using BullMQ pattern)

**Queues:**
- `decision-processing`: Main processing queue
- `retry-queue`: Retry jobs with backoff
- `dead-letter`: Failed jobs for investigation

**Retry Strategy:**
- Max 3 retries
- Exponential backoff: 2^n seconds (2, 4, 8)
- Move to dead-letter after exhaustion

## 4. Design Decisions & Trade-offs

### 4.1 Synchronous vs Asynchronous Processing

| Aspect | Synchronous | Asynchronous (Chosen) |
|--------|-------------|----------------------|
| Latency | Immediate | Slight delay |
| Complexity | Lower | Higher |
| Timeout Risk | High | None |
| Scalability | Limited | High |
| External Calls | Blocking | Non-blocking |

**Decision:** Hybrid approach
- API returns immediately with request ID
- Processing happens asynchronously via queue
- Client polls for status or uses webhook

### 4.2 Database vs Configuration File

| Aspect | DB Storage (Chosen) | JSON Config File |
|--------|-------------------|------------------|
| Runtime Changes | Yes | Requires restart |
| Versioning | Built-in | Manual |
| Query Flexibility | High | Limited |
| Complexity | Higher | Lower |
| Team Collaboration | Yes | No |

**Decision:** Database storage for production-grade configurability

### 4.3 Queue Implementation Choice

| Aspect | Redis/BullMQ | In-Memory | Database |
|--------|-------------|-----------|----------|
| Reliability | High | Low | Medium |
| Persistence | Yes | No | Yes |
| Complexity | Medium | Low | Medium |
| Scalability | High | None | Medium |

**Decision:** Redis-based with in-memory fallback for development

## 5. Scaling Considerations

### 5.1 Horizontal Scaling

```
                    ┌─────────────────┐
                    │   Load Balancer │
                    └────────┬────────┘
                             │
        ┌────────────────────┼────────────────────┐
        │                    │                    │
        ▼                    ▼                    ▼
  ┌──────────┐        ┌──────────┐        ┌──────────┐
  │ Next.js  │        │ Next.js  │        │ Next.js  │
  │ Server 1 │        │ Server 2 │        │ Server N │
  └────┬─────┘        └────┬─────┘        └────┬─────┘
       │                    │                    │
       └────────────────────┼────────────────────┘
                            │
              ┌─────────────┼─────────────┐
              ▼             ▼             ▼
        ┌──────────┐  ┌──────────┐  ┌──────────┐
        │  Redis  │  │ Postgres │  │External  │
        │ Cluster │  │  Replica │  │   APIs   │
        └──────────┘  └──────────┘  └──────────┘
```

### 5.2 Event-Driven Extension

- Emit events on state transitions
- Support webhook notifications
- Enable event sourcing for audit

### 5.3 Database Partitioning Strategy

- Shard by workflow_id for parallel processing
- Archive old requests to separate storage
- Use read replicas for query endpoints

## 6. External Dependencies

### 6.1 Mock Services

| Service | Purpose | Failure Modes |
|---------|---------|---------------|
| Credit Score API | Fetch credit scores | Timeout, 500, 404 |
| Document Verification | Validate documents | Timeout, invalid |
| Address Verification | Validate addresses | Timeout |

### 6.2 Circuit Breaker Pattern

- Track failure counts per external service
- Open circuit after 5 consecutive failures
- Half-open after 30 seconds
- Log all circuit state changes

## 7. Security Considerations

- API authentication via API keys
- Request validation at every layer
- Sensitive data encryption at rest
- Audit logs immutable
- Idempotency prevents duplicate processing

## 8. Monitoring & Observability

### 8.1 Logging Strategy

- Structured JSON logs
- Request correlation IDs
- Log levels: DEBUG, INFO, WARN, ERROR
- Include context: workflow_id, request_id, rule_id

### 8.2 Key Metrics

- Request throughput (requests/sec)
- Decision latency (p50, p95, p99)
- Rule evaluation time
- Error rate by workflow
- Retry success/failure ratio
