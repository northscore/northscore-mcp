import { describe, expect, it } from 'vitest';
import { CHARACTER_LIMIT } from '@/constants/index.js';
import { ToolError } from '@/errors.js';
import { NorthscoreApiClientError } from '@/services/index.js';
import { describeApiError, errorResult, successResult } from '@/tools/helpers.js';

const apiError = (status: number, type: string, message = 'boom', details = {}) =>
  new NorthscoreApiClientError(message, status, type, details);

describe('successResult', () => {
  it('returns the data as structured content and as minified JSON text', () => {
    expect(successResult({ a: 1 })).toEqual({
      content: [{ type: 'text', text: '{"a":1}' }],
      structuredContent: { a: 1 },
    });
  });

  it('refuses an oversized result instead of cutting it', () => {
    const result = successResult({ items: 'x'.repeat(CHARACTER_LIMIT) });
    expect(result.isError).toBe(true);
    expect(result).not.toHaveProperty('structuredContent');
    expect(result.content[0]).toMatchObject({ text: expect.stringContaining('too large') });
  });
});

describe('errorResult', () => {
  it('shows an input error as is', () => {
    expect(errorResult(new ToolError('Unknown group "X"'))).toEqual({
      content: [{ type: 'text', text: 'Unknown group "X"' }],
      isError: true,
    });
  });

  it('hides the detail of unexpected errors', () => {
    const result = errorResult(new Error('secret stack detail'));
    expect(JSON.stringify(result)).not.toContain('secret');
    expect(result.isError).toBe(true);
  });
});

describe('describeApiError', () => {
  it('lists each validation problem', () => {
    const message = describeApiError(
      apiError(422, 'VALIDATION_ERROR', 'Invalid', {
        errors: [{ location: 'query -> league_ids', message: 'Unknown id: nope' }],
      }),
    );
    expect(message).toContain('query -> league_ids: Unknown id: nope.');
    expect(message).toContain('search_leagues');
  });

  it('tells the caller when to retry a 429 or 503', () => {
    expect(
      describeApiError(apiError(429, 'RATE_LIMIT', 'x', { retry_after_seconds: 30 })),
    ).toContain('Retry in 30 seconds');
    expect(describeApiError(apiError(503, 'SERVER_ERROR', 'Could not load games'))).toContain(
      'temporarily unavailable',
    );
    expect(describeApiError(apiError(429, 'RATE_LIMIT'))).toContain('Retry shortly');
    expect(
      describeApiError(
        apiError(503, 'SERVER_ERROR', 'Service unavailable', {
          detail: 'Could not load games for: cebl',
        }),
      ),
    ).toContain('Could not load games for: cebl');
  });

  it('covers timeout, network, key and other failures without leaking the key', () => {
    expect(describeApiError(apiError(408, 'TIMEOUT'))).toMatch(/too long/);
    expect(describeApiError(apiError(0, 'NETWORK_ERROR'))).toMatch(/Could not reach/);
    expect(describeApiError(apiError(403, 'API_KEY_EXPIRED'))).toMatch(/configuration/);
    expect(describeApiError(apiError(404, 'NOT_FOUND', 'Gone'))).toContain('search_leagues');
  });

  it('never repeats upstream internals', () => {
    const detail = 'CEBL service unavailable: API key not configured';
    expect(describeApiError(apiError(503, 'SERVER_ERROR', 'x', { detail }))).not.toContain('key');
    expect(describeApiError(apiError(400, 'API_ERROR', 'x', { detail }))).not.toContain('key');
  });
});
