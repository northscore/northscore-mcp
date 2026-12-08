type Child = Node | string | number | null | undefined | false;

export const SITE_URL = 'https://northscore.ca';

/** The URL when it is a northscore.ca address, otherwise null: results are not trusted blindly. */
export function siteUrl(url: string | null | undefined): string | null {
  return url && URL.canParse(url) && new URL(url).origin === SITE_URL ? url : null;
}

/** Build an element. Text always goes in as text nodes, never as HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | undefined> | null = null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs ?? {})) {
    if (value !== undefined) element.setAttribute(name, value);
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    element.append(child instanceof Node ? child : String(child));
  }
  return element;
}

/** A card: its title, then its content. */
export function card(title: string, ...children: Child[]): HTMLElement {
  return h('section', { class: 'card' }, h('header', null, h('h1', null, title)), ...children);
}

/** Up to three letters standing in for a missing logo. */
export function monogram(name: string, abbreviation?: string | null): string {
  if (abbreviation) return abbreviation.slice(0, 3).toUpperCase();
  const words = name.split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? words.map((word) => word[0]).join('') : name;
  return letters.slice(0, 3).toUpperCase();
}

/** A team logo, falling back to its letters when there is none or it fails to load. */
export function badge(
  name: string,
  logoUrl: string | null | undefined,
  abbreviation?: string | null,
) {
  const letters = h(
    'span',
    { class: 'badge', 'aria-hidden': 'true' },
    monogram(name, abbreviation),
  );
  const src = siteUrl(logoUrl);
  if (!src) return letters;
  const image = h('img', { class: 'badge', src, alt: '', loading: 'lazy' });
  image.addEventListener('error', () => image.replaceWith(letters), { once: true });
  return image;
}

export type OpenLink = (url: string) => void;

/** A link the host opens: a sandboxed view cannot navigate by itself. */
export function link(
  href: string | null | undefined,
  open: OpenLink,
  attrs: Record<string, string | undefined> | null,
  ...children: Child[]
): HTMLElement {
  const url = siteUrl(href);
  if (!url) return h('span', attrs, ...children);
  const anchor = h('a', { ...attrs, href: url, target: '_blank', rel: 'noopener' }, ...children);
  anchor.addEventListener('click', (event) => {
    event.preventDefault();
    open(url);
  });
  return anchor;
}
