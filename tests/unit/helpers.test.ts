import { describe, expect, it } from 'vitest';
import { CHARACTER_LIMIT } from '@/constants/index.js';
import { ToolError } from '@/errors.js';
import { NorthscoreApiClientError, type ApiErrorType } from '@/services/api/client.js';
import { describeApiError, errorResult, successResult } from '@/tools/helpers.js';

const clientError = (status: number, type: ApiErrorType, message = 'boom', details = {}) =>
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
      clientError(422, 'VALIDATION_ERROR', 'Invalid', {
        errors: [{ location: 'query -> league_ids', message: 'Unknown id: nope' }],
      }),
    );
    expect(message).toContain('query -> league_ids: Unknown id: nope.');
    expect(message).toContain('search_leagues');
  });

  it('tells the caller when to retry a 429 or 503', () => {
    expect(
      describeApiError(clientError(429, 'RATE_LIMIT', 'x', { retry_after_seconds: 30 })),
    ).toContain('Retry in 30 seconds');
    expect(describeApiError(clientError(503, 'SERVER_ERROR', 'Could not load games'))).toContain(
      'temporarily unavailable',
    );
    expect(describeApiError(clientError(429, 'RATE_LIMIT'))).toContain('Retry shortly');
    expect(
      describeApiError(
        clientError(503, 'SERVER_ERROR', 'Service unavailable', {
          detail: 'Could not load games for: cebl',
        }),
      ),
    ).toContain('Could not load games for: cebl');
  });

  it('covers timeout, network, key and other failures without leaking the key', () => {
    expect(describeApiError(clientError(408, 'TIMEOUT'))).toMatch(/too long/);
    expect(describeApiError(clientError(0, 'NETWORK_ERROR'))).toMatch(/Could not reach/);
    expect(describeApiError(clientError(403, 'FORBIDDEN'))).toMatch(/configuration/);
    expect(describeApiError(clientError(404, 'NOT_FOUND', 'Gone'))).toContain('search_leagues');
  });

  it('never repeats upstream internals', () => {
    const detail = 'CEBL service unavailable: API key not configured';
    expect(describeApiError(clientError(503, 'SERVER_ERROR', 'x', { detail }))).not.toContain(
      'key',
    );
    expect(describeApiError(clientError(400, 'API_ERROR', 'x', { detail }))).not.toContain('key');
  });
});
