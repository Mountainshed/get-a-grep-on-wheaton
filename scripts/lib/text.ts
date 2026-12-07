import * as cheerio from 'cheerio';

/** Decode HTML entities in a short string such as a title. */
export function decodeEntities(input: string): string {
  if (!input.includes('&')) return input;
  return cheerio.load(`<p>${input.replace(/</g, '&lt;')}</p>`)('p').text();
}

const BLOCK_TAGS = 'p, div, li, h1, h2, h3, h4, h5, h6, tr, section, article, blockquote, ul, ol';

/** Convert an HTML fragment to readable plain text with paragraph breaks. */
export function htmlToText(html: string | null | undefined): string {
  if (!html) return '';
  // Some feeds double-encode their HTML (e.g. "&lt;p&gt;"). Decode once first.
  const source = /&lt;\/?[a-z][^&]*&gt;/i.test(html) && !/<[a-z]/i.test(html) ? decodeEntities(html) : html;
  const $ = cheerio.load(`<div id="root">${source}</div>`);
  const root = $('#root');
  root.find('script, style, noscript, iframe, img, svg').remove();
  root.find('br').replaceWith('\n');
  root.find(BLOCK_TAGS).each((_, el) => {
    $(el).prepend('\n').append('\n');
  });
  return cleanWhitespace(root.text());
}

/** Collapse runs of spaces, keep at most one blank line between paragraphs. */
export function cleanWhitespace(text: string): string {
  return text
    .replace(/ /g, ' ')
    .split('\n')
    .map((line) => line.replace(/[ \t\f\v]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Single-line version of a string: all whitespace collapsed to one space. */
export function oneLine(text: string | null | undefined): string {
  return (text ?? '').replace(/\s+/g, ' ').trim();
}

/** Truncate at a word boundary and add an ellipsis. */
export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

/** Make a URL absolute against a base, returning null for junk. */
export function absoluteUrl(href: string | null | undefined, base: string): string | null {
  if (!href) return null;
  try {
    return new URL(href, base).toString();
  } catch {
    return null;
  }
}
