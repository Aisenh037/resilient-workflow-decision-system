import { logger } from '@/lib/logger';
import { createWorkflowEngine } from '@/engine/workflowEngine';
import { prisma } from '@/lib/prisma';

interface QueueJob {
  id: string;
  requestId: string;
  type: 'process' | 'retry';
  retryCount: number;
  scheduledAt: Date;
  data?: any;
}

class InMemoryQueue {
  private jobs: Map<string, QueueJob> = new Map();
  private processing: Set<string> = new Set();
  private intervalId: NodeJS.Timeout | null = null;
  private readonly pollInterval: number;

  constructor(pollInterval: number = 1000) {
    this.pollInterval = pollInterval;
  }

  start(): void {
    if (this.intervalId) {
      return;
    }

    this.intervalId = setInterval(() => this.processJobs(), this.pollInterval);
    logger.info('Queue processor started', { pollInterval: this.pollInterval });
  }

  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
      logger.info('Queue processor stopped');
    }
  }

  async addJob(requestId: string, type: 'process' | 'retry', delayMs: number = 0, data?: any): Promise<string> {
    const jobId = `${requestId}-${Date.now()}-${Math.random().toString(36).substring(7)}`;
    const scheduledAt = new Date(Date.now() + delayMs);

    const job: QueueJob = {
      id: jobId,
      requestId,
      type,
      retryCount: 0,
      scheduledAt,
      data,
    };

    this.jobs.set(jobId, job);
    logger.debug('Job added to queue', { jobId, requestId, type, delayMs });

    return jobId;
  }

  private async processJobs(): Promise<void> {
    const now = new Date();
    const readyJobs = Array.from(this.jobs.values())
      .filter((job) => !this.processing.has(job.id) && job.scheduledAt <= now)
      .sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime());

    for (const job of readyJobs) {
      this.processing.add(job.id);
      
      try {
        await this.processJob(job);
      } catch (error) {
        logger.error('Error processing job', {
          jobId: job.id,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      } finally {
        this.processing.delete(job.id);
        this.jobs.delete(job.id);
      }
    }
  }

  private async processJob(job: QueueJob): Promise<void> {
    logger.info('Processing job', { jobId: job.id, requestId: job.requestId, type: job.type });

    const workflowEngine = createWorkflowEngine(prisma);

    if (job.type === 'retry') {
      await workflowEngine.retryRequest(job.requestId);
    } else {
      await workflowEngine.processRequest(job.requestId);
    }

    logger.info('Job completed', { jobId: job.id, requestId: job.requestId });
  }

  getQueueStats(): { pending: number; processing: number } {
    return {
      pending: this.jobs.size,
      processing: this.processing.size,
    };
  }

  getJobs(): QueueJob[] {
    return Array.from(this.jobs.values());
  }
}

export const retryQueue = new InMemoryQueue();

export function calculateBackoff(retryCount: number, baseDelayMs: number = 1000): number {
  return baseDelayMs * Math.pow(2, retryCount);
}

export async function scheduleRetry(requestId: string, retryCount: number, maxRetries: number): Promise<void> {
  if (retryCount >= maxRetries) {
    logger.warn('Max retries exhausted, moving to dead letter', { requestId, retryCount, maxRetries });
    return;
  }

  const delayMs = calculateBackoff(retryCount);
  await retryQueue.addJob(requestId, 'retry', delayMs, { retryCount });

  logger.info('Retry scheduled', { requestId, retryCount, delayMs });
}
