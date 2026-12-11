// Regenerates src/types/generated.ts with only the API schemas this server reads.
// The spec address comes from NORTHSCORE_OPENAPI_URL (a local `.env`, or a CI secret).
import { writeFile } from 'node:fs/promises';
import openapiTS, { astToString } from 'openapi-typescript';

/** The schemas the code imports; everything they refer to is kept too. */
const KEEP = ['Game', 'GenericStandings'];
const OUTPUT = 'src/types/generated.ts';
const REF_PREFIX = '#/components/schemas/';

const url = process.env.NORTHSCORE_OPENAPI_URL;
if (!url) throw new Error('Set NORTHSCORE_OPENAPI_URL to the OpenAPI spec address');

const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
if (!response.ok) throw new Error(`The spec request failed with HTTP ${response.status}`);
const spec = await response.json();
const all = spec.components?.schemas ?? {};

function collectRefs(node, found) {
  if (Array.isArray(node)) {
    for (const item of node) collectRefs(item, found);
  } else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      if (key === '$ref' && typeof value === 'string' && value.startsWith(REF_PREFIX)) {
        found.add(value.slice(REF_PREFIX.length));
      } else {
        collectRefs(value, found);
      }
    }
  }
}

const kept = new Set();
const queue = [...KEEP];
while (queue.length > 0) {
  const name = queue.pop();
  if (kept.has(name)) continue;
  if (!(name in all)) throw new Error(`The spec has no schema named ${name}`);
  kept.add(name);
  const refs = new Set();
  collectRefs(all[name], refs);
  queue.push(...refs);
}

const schemas = Object.fromEntries([...kept].sort().map((name) => [name, all[name]]));
const ast = await openapiTS({
  openapi: spec.openapi,
  info: { title: 'Northscore API (subset)', version: '1' },
  paths: {},
  components: { schemas },
});
await writeFile(OUTPUT, astToString(ast));
console.info(`Wrote ${OUTPUT} with ${kept.size} schemas`);
