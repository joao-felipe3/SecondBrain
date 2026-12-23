import { classifyAiFailure } from '@src/ai/services/core/ai-failure.util';

describe('classifyAiFailure', () => {
  it('should recognize credit errors (402), rate limits and anything else', () => {
    expect(classifyAiFailure({ status: 402 })).toBe('credits');
    expect(classifyAiFailure(new Error('HTTP 402 Payment Required'))).toBe('credits');
    expect(classifyAiFailure({ code: 'RATE_LIMIT' })).toBe('rate-limit');
    expect(classifyAiFailure(new Error('429 Too Many Requests'))).toBe('rate-limit');
    expect(classifyAiFailure(new Error('RESOURCE_EXHAUSTED: quota'))).toBe('rate-limit');
    expect(classifyAiFailure(new Error('boom'))).toBe('ai-error');
    expect(classifyAiFailure(undefined)).toBe('ai-error');
  });
});
