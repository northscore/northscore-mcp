import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SERVER_INFO } from '@/server.js';

function readJson(path: string): Record<string, unknown> {
  return JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')) as Record<
    string,
    unknown
  >;
}

// server.json is the MCP Registry listing. The registry rejects a version it
// has already seen, so the three version strings must move together.
describe('server.json', () => {
  const listing = readJson('server.json');

  it('has the same version as the server and package.json', () => {
    expect(listing.version).toBe(SERVER_INFO.version);
    expect(readJson('package.json').version).toBe(SERVER_INFO.version);
  });

  it('stays inside the registry limits', () => {
    expect(listing.name).toBe('ca.northscore/mcp');
    expect(String(listing.description).length).toBeLessThanOrEqual(100);
  });

  it('uses an icon served from northscore.ca', () => {
    const icons = listing.icons as { src: string; mimeType: string }[];
    expect(icons.length).toBeGreaterThan(0);
    for (const icon of icons) {
      expect(icon.src.startsWith('https://northscore.ca/')).toBe(true);
      expect(icon.mimeType).toBe('image/png');
    }
  });

  it('describes the server the same way as SERVER_INFO', () => {
    const { title, description, websiteUrl, icons } = listing;
    expect(SERVER_INFO).toMatchObject({ title, description, websiteUrl });
    expect(SERVER_INFO.icons).toEqual(icons);
  });

  it('lists the hosted endpoint', () => {
    expect(listing.remotes).toEqual([
      { type: 'streamable-http', url: 'https://mcp.northscore.ca/mcp' },
    ]);
  });
});
