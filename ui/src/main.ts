import {
  App,
  applyDocumentTheme,
  applyHostFonts,
  applyHostStyleVariables,
  type McpUiHostContext,
} from '@modelcontextprotocol/ext-apps';
import type {
  FindNextGameOutput,
  GetGamesOutput,
  GetStandingsOutput,
} from '../../src/contract/outputs.js';
import { h } from './dom.js';
import { renderGames, renderNextGame } from './games.js';
import { renderStandings } from './standings.js';

/** Result `_meta` key holding team logo URLs by entity id (see src/ui/resource.ts). */
const LOGOS_META_KEY = 'ca.northscore/logos';

type Result =
  | { kind: 'games'; data: GetGamesOutput }
  | { kind: 'next'; data: FindNextGameOutput }
  | { kind: 'standings'; data: GetStandingsOutput }
  | { kind: 'message'; text: string };

const root = document.getElementById('root') ?? document.body;
const app = new App({ name: 'Northscore', version: '1.0.0' });

let result: Result | null = null;
let logos: Record<string, string> = {};
let expanded = false;
let table = 0;
let context: McpUiHostContext = {};

/** Which tool answered, read from the shape of its result. */
function classify(content: unknown): Result | null {
  if (typeof content !== 'object' || content === null) return null;
  if ('games' in content) return { kind: 'games', data: content as GetGamesOutput };
  if ('tables' in content) return { kind: 'standings', data: content as GetStandingsOutput };
  if ('game' in content) return { kind: 'next', data: content as FindNextGameOutput };
  return null;
}

function open(url: string): void {
  app.openLink({ url }).catch(() => undefined);
}

function expand(): void {
  expanded = true;
  if (context.availableDisplayModes?.includes('fullscreen')) {
    app.requestDisplayMode({ mode: 'fullscreen' }).catch(() => undefined);
  }
  render();
}

function view(): HTMLElement {
  if (!result) return h('p', { class: 'empty' }, 'Loading…');
  const { locale } = context;
  switch (result.kind) {
    case 'games':
      return renderGames(result.data, { open, logos, locale, expanded, onExpand: expand });
    case 'next':
      return renderNextGame(result.data, { open, logos, locale, expanded, onExpand: expand });
    case 'standings':
      return renderStandings(result.data, {
        open,
        table,
        onTable: (index) => {
          table = index;
          render();
        },
      });
    case 'message':
      return h('p', { class: 'empty' }, result.text);
  }
}

function render(): void {
  // Redrawing replaces the buttons, so put keyboard focus back on the one that was pressed
  const focused = (document.activeElement as HTMLElement | null)?.dataset.focus;
  root.replaceChildren(view());
  if (focused) root.querySelector<HTMLElement>(`[data-focus="${focused}"]`)?.focus();
}

function applyContext(next: McpUiHostContext): void {
  const wasFullscreen = context.displayMode === 'fullscreen';
  context = { ...context, ...next };
  // A locale the browser cannot use would make every date throw
  try {
    Intl.DateTimeFormat.supportedLocalesOf(context.locale ?? []);
  } catch {
    delete context.locale;
  }
  if (next.theme) applyDocumentTheme(next.theme);
  if (next.styles?.variables) applyHostStyleVariables(next.styles.variables);
  if (next.styles?.css?.fonts) applyHostFonts(next.styles.css.fonts);
  if (next.safeAreaInsets) {
    const { top, right, bottom, left } = next.safeAreaInsets;
    document.body.style.padding = `${top}px ${right}px ${bottom}px ${left}px`;
  }
  // Leaving fullscreen puts the short list back
  if (wasFullscreen && context.displayMode === 'inline') expanded = false;
}

app.ontoolresult = (params) => {
  const meta = params._meta?.[LOGOS_META_KEY];
  logos = typeof meta === 'object' && meta !== null ? (meta as Record<string, string>) : {};
  const text = params.content?.find((block) => block.type === 'text')?.text;
  result =
    (params.isError ? null : classify(params.structuredContent)) ??
    ({ kind: 'message', text: text ?? 'Nothing to show.' } satisfies Result);
  expanded = context.displayMode === 'fullscreen';
  table = 0;
  render();
};

app.ontoolcancelled = () => {
  result = { kind: 'message', text: 'Cancelled.' };
  render();
};

app.onhostcontextchanged = (next) => {
  applyContext(next);
  render();
};

render();
await app.connect();
applyContext(app.getHostContext() ?? {});
render();
