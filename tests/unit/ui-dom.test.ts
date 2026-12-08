// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { badge, h, link, monogram, siteUrl } from '../../ui/src/dom.js';

describe('siteUrl', () => {
  it('keeps northscore.ca addresses and drops everything else', () => {
    expect(siteUrl('https://northscore.ca/leagues/cebl')).toBe(
      'https://northscore.ca/leagues/cebl',
    );
    expect(siteUrl('https://evil.example/x')).toBeNull();
    expect(siteUrl('https://northscore.ca.evil.example/x')).toBeNull();
    expect(siteUrl('http://northscore.ca/x')).toBeNull();
    expect(siteUrl('javascript:alert(1)')).toBeNull();
    expect(siteUrl('not a url')).toBeNull();
    expect(siteUrl(null)).toBeNull();
  });
});

describe('h', () => {
  it('adds text as text nodes, never as HTML', () => {
    const el = h('p', null, '<img src=x onerror=alert(1)>');
    expect(el.children).toHaveLength(0);
    expect(el.textContent).toBe('<img src=x onerror=alert(1)>');
  });

  it('skips empty children and undefined attributes', () => {
    const el = h('p', { class: undefined, id: 'a' }, null, undefined, false, 0, 'x');
    expect(el.getAttribute('class')).toBeNull();
    expect(el.id).toBe('a');
    expect(el.textContent).toBe('0x');
  });
});

describe('monogram', () => {
  it('prefers the abbreviation, then initials, then the first letters', () => {
    expect(monogram('Calgary Surge', 'cgy')).toBe('CGY');
    expect(monogram('Calgary Surge')).toBe('CS');
    expect(monogram('Toronto Maple Leafs Hockey')).toBe('TML');
    expect(monogram('Waterloo')).toBe('WAT');
  });
});

describe('badge', () => {
  it('shows letters when the logo is missing or not on northscore.ca', () => {
    expect(badge('Waterloo', null).tagName).toBe('SPAN');
    expect(badge('Waterloo', 'https://evil.example/logo.png').tagName).toBe('SPAN');
  });

  it('shows the logo, and falls back to letters if it fails to load', () => {
    const holder = document.createElement('div');
    const el = badge('Waterloo', 'https://northscore.ca/logo.png');
    holder.append(el);
    expect(el.tagName).toBe('IMG');
    el.dispatchEvent(new Event('error'));
    expect(holder.textContent).toBe('WAT');
    expect(holder.querySelector('img')).toBeNull();
  });
});

describe('link', () => {
  it('opens a northscore.ca link through the host, not the browser', () => {
    const open = vi.fn();
    const el = link('https://northscore.ca/x', open, { class: 'more' }, 'Go');
    const click = new MouseEvent('click', { cancelable: true });
    el.dispatchEvent(click);
    expect(el.tagName).toBe('A');
    expect(el.getAttribute('rel')).toBe('noopener');
    expect(click.defaultPrevented).toBe(true);
    expect(open).toHaveBeenCalledWith('https://northscore.ca/x');
  });

  it('renders plain text when the link is missing or foreign', () => {
    const open = vi.fn();
    for (const href of [null, undefined, 'https://evil.example/x']) {
      const el = link(href, open, null, 'Go');
      expect(el.tagName).toBe('SPAN');
      expect(el.getAttribute('href')).toBeNull();
    }
  });
});
