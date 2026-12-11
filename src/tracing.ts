/**
 * Tracing helpers. They use the OpenTelemetry API only, so they do nothing (and cost
 * nothing) until `tracing-setup.ts` registers an exporter: stdio and tests stay untraced.
 *
 * Never put request bodies, tool arguments, search text, IP addresses, headers or the
 * API key in a span.
 */

import {
  context,
  propagation,
  SpanStatusCode,
  trace,
  type Attributes,
  type Span,
  type SpanKind,
} from '@opentelemetry/api';

const tracer = trace.getTracer('northscore-mcp');

/** Run `work` inside a span. A thrown error marks the span as failed and is rethrown. */
export function withSpan<T>(
  name: string,
  options: { kind?: SpanKind; attributes?: Attributes },
  work: (span: Span) => Promise<T>,
): Promise<T> {
  return tracer.startActiveSpan(name, options, async (span) => {
    try {
      return await work(span);
    } catch (error) {
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw error;
    } finally {
      span.end();
    }
  });
}

/** Mark a span as failed with a short, fixed label (never a message that may echo input). */
export function failSpan(span: Span, errorType: string): void {
  span.setAttribute('error.type', errorType);
  span.setStatus({ code: SpanStatusCode.ERROR });
}

/** Note something on the current span, if there is one. */
export function addSpanEvent(name: string): void {
  trace.getActiveSpan()?.addEvent(name);
}

/** W3C trace headers for a request to our own API, so its trace continues this one. */
export function traceHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  propagation.inject(context.active(), headers);
  return headers;
}
