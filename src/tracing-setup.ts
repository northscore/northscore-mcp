/**
 * Sends traces to Pydantic Logfire from the hosted server. Imported by `handler.ts`
 * only, and off unless `LOGFIRE_TOKEN` is set.
 */

import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-proto';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { BatchSpanProcessor, NodeTracerProvider } from '@opentelemetry/sdk-trace-node';
import { waitUntil } from '@vercel/functions';
import { config } from './config/env.js';
import { errorMessage } from './errors.js';
import { logger } from './logger.js';

function start(token: string, version: string): NodeTracerProvider {
  const provider = new NodeTracerProvider({
    resource: resourceFromAttributes({
      // Named like the other Northscore services in the shared project (api, cms, pipeline)
      'service.name': 'mcp',
      'service.version': version,
      'deployment.environment.name': process.env.VERCEL_ENV ?? 'development',
    }),
    spanProcessors: [
      new BatchSpanProcessor(
        new OTLPTraceExporter({
          url: `${config.logfireBaseUrl}/v1/traces`,
          // Logfire takes the write token as is, with no "Bearer" prefix
          headers: { Authorization: token },
        }),
      ),
    ],
  });
  // Also sets the context manager, which gives child spans their parent
  provider.register();
  return provider;
}

let provider: NodeTracerProvider | undefined;

/** Start tracing once per function instance. Does nothing without a token. */
export function setupTracing(version: string): void {
  if (!config.logfireToken || provider) return;
  provider = start(config.logfireToken, version);
}

/** Read a copy of the body to its end without keeping it. */
async function bodyDone(response: Response): Promise<void> {
  await response.clone().body?.pipeTo(new WritableStream());
}

/**
 * Send finished spans without delaying the answer. A 2025-era answer is a stream and its
 * span ends only when the stream does, so the flush waits for the body to finish first.
 * `waitUntil` keeps the function alive meanwhile. Pass no response after a thrown error.
 */
export function flushTraces(response?: Response): void {
  const active = provider;
  if (!active) return;
  waitUntil(
    (response ? bodyDone(response) : Promise.resolve())
      .then(() => active.forceFlush())
      .catch((error: unknown) => {
        logger.warn('Trace export failed', { error: errorMessage(error) });
      }),
  );
}
