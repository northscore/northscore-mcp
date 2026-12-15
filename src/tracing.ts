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

/** Spans `failSpan` labelled as expected, so the error rethrown after it does not mark them failed. */
const expected = new WeakSet<Span>();

/** Run `work` inside a span. A thrown error marks the span as failed (unless labelled expected) and is rethrown. */
export function withSpan<T>(
  name: string,
  options: { kind?: SpanKind; attributes?: Attributes },
  work: (span: Span) => Promise<T>,
): Promise<T> {
  return tracer.startActiveSpan(name, options, async (span) => {
    try {
      return await work(span);
    } catch (error) {
      if (!expected.has(span)) span.setStatus({ code: SpanStatusCode.ERROR });
      throw error;
    } finally {
      span.end();
    }
  });
}

/**
 * Label a span with a short, fixed reason (never a message that may echo input) and mark it
 * failed. `fault: false` (a refusal caused by the caller's input) keeps the reason but leaves
 * the status unset, so it isn't counted as an error.
 */
export function failSpan(span: Span, errorType: string, { fault = true } = {}): void {
  span.setAttribute('error.type', errorType);
  if (fault) span.setStatus({ code: SpanStatusCode.ERROR });
  else expected.add(span);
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
