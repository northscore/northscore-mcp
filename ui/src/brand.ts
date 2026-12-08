import { h, link, type OpenLink } from './dom.js';
import markOnDark from './assets/ns-mark-on-dark.png';
import markOnLight from './assets/ns-mark-on-light.png';

const SITE_URL = 'https://northscore.ca';

/** The card's footer: the Northscore mark and a link to the matching page on northscore.ca. */
export function brandFooter(href: string | null | undefined, label: string, open: OpenLink) {
  return h(
    'footer',
    null,
    link(
      href ?? SITE_URL,
      open,
      { class: 'more' },
      // Both marks ship inline; CSS shows the one that suits the theme
      h('img', { class: 'mark on-light', src: markOnLight, alt: '' }),
      h('img', { class: 'mark on-dark', src: markOnDark, alt: '' }),
      label,
    ),
  );
}
