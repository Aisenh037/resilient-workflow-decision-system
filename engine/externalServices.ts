import { logger } from '@/lib/logger';

export interface ExternalServiceConfig {
  name: string;
  baseUrl: string;
  timeoutMs: number;
}

export interface ExternalServiceResponse {
  success: boolean;
  data?: unknown;
  error?: string;
}

export class CircuitBreaker {
  private failures: number = 0;
  private lastFailureTime: number = 0;
  private state: 'closed' | 'open' | 'half-open' = 'closed';
  private readonly threshold: number;
  private readonly timeout: number;

  constructor(threshold: number = 5, timeout: number = 30000) {
    this.threshold = threshold;
    this.timeout = timeout;
  }

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === 'open') {
      if (Date.now() - this.lastFailureTime > this.timeout) {
        this.state = 'half-open';
        logger.info('Circuit breaker half-open', { state: this.state });
      } else {
        throw new Error('Circuit breaker is open');
      }
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  private onSuccess(): void {
    this.failures = 0;
    if (this.state === 'half-open') {
      this.state = 'closed';
      logger.info('Circuit breaker closed', { state: this.state });
    }
  }

  private onFailure(): void {
    this.failures++;
    this.lastFailureTime = Date.now();

    if (this.failures >= this.threshold) {
      this.state = 'open';
      logger.warn('Circuit breaker opened', { failures: this.failures });
    }
  }

  getState(): string {
    return this.state;
  }
}

class MockExternalService {
  private circuits: Map<string, CircuitBreaker> = new Map();
  private failureMode: Map<string, { enabled: boolean; type: 'timeout' | 'error' | 'random' }> = new Map();

  configureFailureMode(serviceName: string, type: 'timeout' | 'error' | 'random', enabled: boolean = true): void {
    this.failureMode.set(serviceName, { enabled, type });
  }

  private getCircuit(serviceName: string): CircuitBreaker {
    if (!this.circuits.has(serviceName)) {
      this.circuits.set(serviceName, new CircuitBreaker());
    }
    return this.circuits.get(serviceName)!;
  }

  async callCreditScore(ssn: string): Promise<ExternalServiceResponse> {
    const serviceName = 'credit_score';
    const circuit = this.getCircuit(serviceName);
    const failureConfig = this.failureMode.get(serviceName);

    return circuit.execute(async () => {
      if (failureConfig?.enabled) {
        if (failureConfig.type === 'timeout') {
          logger.warn('Simulating timeout for credit score service');
          await new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), 60000));
        } else if (failureConfig.type === 'error') {
          throw new Error('Credit score service unavailable');
        } else if (failureConfig.type === 'random' && Math.random() < 0.5) {
          throw new Error('Random failure');
        }
      }

      await this.simulateLatency();

      const hash = this.hashString(ssn);
      const score = 300 + (hash % 650);

      logger.info('Credit score retrieved', { ssn: ssn.substring(0, 4) + '****', score });

      return {
        success: true,
        data: {
          score,
          grade: score >= 800 ? 'Excellent' : score >= 700 ? 'Good' : score >= 650 ? 'Fair' : 'Poor',
          source: 'mock_credit_bureau',
        },
      };
    });
  }

  async callDocumentVerification(documentId: string): Promise<ExternalServiceResponse> {
    const serviceName = 'document_verification';
    const circuit = this.getCircuit(serviceName);
    const failureConfig = this.failureMode.get(serviceName);

    return circuit.execute(async () => {
      if (failureConfig?.enabled) {
        if (failureConfig.type === 'timeout') {
          logger.warn('Simulating timeout for document verification');
          await new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), 60000));
        } else if (failureConfig.type === 'error') {
          throw new Error('Document verification service unavailable');
        } else if (failureConfig.type === 'random' && Math.random() < 0.5) {
          throw new Error('Random failure');
        }
      }

      await this.simulateLatency();

      const hash = this.hashString(documentId);
      const isValid = hash % 10 !== 0;

      logger.info('Document verification completed', { documentId: documentId.substring(0, 4) + '****', isValid });

      return {
        success: true,
        data: {
          documentId,
          isValid,
          verificationStatus: isValid ? 'VERIFIED' : 'FAILED',
          expirationDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
        },
      };
    });
  }

  async callAddressVerification(address: {
    street: string;
    city: string;
    state: string;
    zip: string;
  }): Promise<ExternalServiceResponse> {
    const serviceName = 'address_verification';
    const circuit = this.getCircuit(serviceName);
    const failureConfig = this.failureMode.get(serviceName);

    return circuit.execute(async () => {
      if (failureConfig?.enabled) {
        if (failureConfig.type === 'timeout') {
          logger.warn('Simulating timeout for address verification');
          await new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), 60000));
        } else if (failureConfig.type === 'error') {
          throw new Error('Address verification service unavailable');
        }
      }

      await this.simulateLatency();

      const hash = this.hashString(JSON.stringify(address));
      const isValid = hash % 5 !== 0;

      return {
        success: true,
        data: {
          isValid,
          standardizedAddress: isValid ? {
            street: address.street.toUpperCase(),
            city: address.city.toUpperCase(),
            state: address.state.toUpperCase(),
            zip: address.zip,
          } : null,
          deliverable: isValid,
        },
      };
    });
  }

  private async simulateLatency(): Promise<void> {
    const latency = 100 + Math.random() * 200;
    await new Promise((resolve) => setTimeout(resolve, latency));
  }

  private hashString(str: string): number {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return Math.abs(hash);
  }

  getCircuitState(serviceName: string): string {
    return this.circuits.get(serviceName)?.getState() || 'closed';
  }

  resetCircuit(serviceName: string): void {
    this.circuits.delete(serviceName);
    logger.info('Circuit breaker reset', { serviceName });
  }
}

export const mockExternalService = new MockExternalService();
