#!/usr/bin/env node
// Keeps the Markdown docs honest. Run: node scripts/check-docs.mjs
// Fails when a doc (1) links to or names a repo file that does not exist,
// (2) has a line that goes stale by itself (build numbers, dated status,
// ticked checkboxes), or (3) AGENTS.md outgrows its line cap.
// The rules are in AGENTS.md, "Keeping docs true".
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';

const AGENTS_MAX_LINES = 300;

// Docs that are allowed to carry dates and history.
const UNCHECKED = [/^CHANGELOG\.md$/, /^docs\/prd\//, /^\.agents\//, /(^|\/)node_modules\//];

const BANNED = [
  [/versionCode\s*\(?(currently\s*)?\*{0,2}\d/i, 'build number (versionCode)'],
  [/CURRENT_PROJECT_VERSION[^\n]*\d/, 'build number (CURRENT_PROJECT_VERSION)'],
  [/\(build \d+\)/i, 'build number'],
  [/\bcurrently\s+`?\d/i, 'a number that moves ("currently N")'],
  [
    /\bas of (20\d\d|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \d)/i,
    'dated status ("as of")',
  ],
  [/\*\*Updated:\*\*\s*20\d\d/, 'dated status ("Updated:")'],
  [/^\s*[-*] \[x\]/i, 'ticked checkbox (finished work belongs in git history)'],
];

// A backticked token is checked as a path only when it starts with a real top-level folder.
const SKIP_PATH = /[*{}<>$|=\s]|\[[a-z.]+\]|…|YYYY/;

// Paths in docs are relative to the repo root, wherever the script is run from.
process.chdir(execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim());

const tracked = execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n').filter(Boolean);
const docs = tracked.filter((f) => f.endsWith('.md') && !UNCHECKED.some((re) => re.test(f)));
const topLevelDirs = new Set(tracked.filter((f) => f.includes('/')).map((f) => f.split('/')[0]));
const errors = [];

// Git-ignored paths (build output, generated files) are fine to name: they exist after a build.
function exists(path) {
  const clean = path.replace(/\/$/, '');
  if (existsSync(clean)) return true;
  try {
    execFileSync('git', ['check-ignore', '-q', clean]);
    return true;
  } catch {
    return false;
  }
}

for (const file of docs) {
  let inFence = false;
  readFileSync(file, 'utf8')
    .split('\n')
    .forEach((line, index) => {
      const where = `${file}:${index + 1}`;
      if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
      if (inFence) return;

      for (const [pattern, why] of BANNED) {
        if (pattern.test(line)) errors.push(`${where}: ${why}`);
      }

      // Relative Markdown links: [text](path) or [text](path#anchor)
      for (const [, target] of line.matchAll(/\]\(([^)\s]+)\)/g)) {
        if (/^(https?:|mailto:|#)/.test(target)) continue;
        const path = normalize(join(dirname(file), decodeURI(target.split('#')[0])));
        if (!exists(path)) errors.push(`${where}: link to missing file ${target}`);
      }

      // Backticked repo paths: `src/lib/foo.ts`, `docs/X.md:12`
      for (const [, token] of line.matchAll(/`([^`]+)`/g)) {
        const path = token.replace(/:\d+(-\d+)?$/, '');
        const top = path.split('/')[0];
        if (!path.includes('/') || !topLevelDirs.has(top) || SKIP_PATH.test(path)) continue;
        if (!exists(path)) errors.push(`${where}: names missing path ${path}`);
      }
    });
}

if (existsSync('AGENTS.md')) {
  const lines = readFileSync('AGENTS.md', 'utf8').split('\n').length;
  if (lines > AGENTS_MAX_LINES) {
    errors.push(
      `AGENTS.md: ${lines} lines, the cap is ${AGENTS_MAX_LINES}. Move detail into docs/ and link it.`,
    );
  }
}

if (errors.length > 0) {
  console.error(errors.join('\n'));
  console.error(`\ncheck-docs: ${errors.length} problem(s) in ${docs.length} file(s)`);
  process.exit(1);
}
console.log(`check-docs: ${docs.length} file(s) OK`);
