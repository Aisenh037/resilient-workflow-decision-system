import { CircuitBreaker } from '@/engine/externalServices';

describe('CircuitBreaker', () => {
  let circuitBreaker: CircuitBreaker;

  beforeEach(() => {
    circuitBreaker = new CircuitBreaker(3, 1000);
  });

  it('should start in closed state', () => {
    expect(circuitBreaker.getState()).toBe('closed');
  });

  it('should execute function successfully', async () => {
    const result = await circuitBreaker.execute(async () => 'success');
    expect(result).toBe('success');
    expect(circuitBreaker.getState()).toBe('closed');
  });

  it('should open after threshold failures', async () => {
    for (let i = 0; i < 3; i++) {
      try {
        await circuitBreaker.execute(async () => {
          throw new Error('Failure');
        });
      } catch (e) {
        // Expected
      }
    }

    expect(circuitBreaker.getState()).toBe('open');
  });

  it('should reject requests when open', async () => {
    for (let i = 0; i < 3; i++) {
      try {
        await circuitBreaker.execute(async () => {
          throw new Error('Failure');
        });
      } catch (e) {
        // Expected
      }
    }

    await expect(
      circuitBreaker.execute(async () => 'success')
    ).rejects.toThrow('Circuit breaker is open');
  });

  it('should transition to half-open after timeout', async () => {
    for (let i = 0; i < 3; i++) {
      try {
        await circuitBreaker.execute(async () => {
          throw new Error('Failure');
        });
      } catch (e) {
        // Expected
      }
    }

    expect(circuitBreaker.getState()).toBe('open');

    await new Promise((resolve) => setTimeout(resolve, 1100));

    await expect(
      circuitBreaker.execute(async () => 'success')
    ).rejects.toThrow('Circuit breaker is open');

    expect(circuitBreaker.getState()).toBe('half-open');
  });

  it('should close after successful execution in half-open state', async () => {
    for (let i = 0; i < 3; i++) {
      try {
        await circuitBreaker.execute(async () => {
          throw new Error('Failure');
        });
      } catch (e) {
        // Expected
      }
    }

    await new Promise((resolve) => setTimeout(resolve, 1100));

    await circuitBreaker.execute(async () => 'success');

    expect(circuitBreaker.getState()).toBe('closed');
  });
});
