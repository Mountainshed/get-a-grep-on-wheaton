/** RSS 2.0 writer for /feed.xml. */
import type { GrepEvent } from './event';
import { formatDayShort, formatWhen, startKey } from './time';

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtml(value: string): string {
  return escapeXml(value).replace(/\n/g, '<br>');
}

export interface RssOptions {
  siteUrl: string;
  title: string;
  description: string;
  generatedAt: string;
}

export function buildRss(events: GrepEvent[], opts: RssOptions): string {
  const site = opts.siteUrl.replace(/\/$/, '');
  const items = events.map((e) => {
    const when = `${formatDayShort(startKey(e))} · ${formatWhen(e)}`;
    const where = [e.venue_name, e.address, e.town].filter(Boolean).join(', ');
    const html = [
      `<p><strong>${escapeHtml(when)}</strong>${where ? `<br>${escapeHtml(where)}` : ''}</p>`,
      e.description ? `<p>${escapeHtml(e.description)}</p>` : '',
      `<p>Source: <a href="${escapeXml(e.source_url)}">${escapeHtml(e.source_name)}</a> · ` +
        `<a href="${site}/ics/${e.id}.ics">Add to calendar</a></p>`,
    ].join('');
    return [
      '    <item>',
      `      <title>${escapeXml(`${formatDayShort(startKey(e))}: ${e.title}`)}</title>`,
      `      <link>${escapeXml(e.source_url)}</link>`,
      `      <guid isPermaLink="false">${e.id}</guid>`,
      ...e.categories.map((c) => `      <category>${escapeXml(c)}</category>`),
      `      <description>${escapeXml(html)}</description>`,
      '    </item>',
    ].join('\n');
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${escapeXml(opts.title)}</title>`,
    `    <link>${site}/</link>`,
    `    <description>${escapeXml(opts.description)}</description>`,
    '    <language>en-us</language>',
    `    <lastBuildDate>${new Date(opts.generatedAt).toUTCString()}</lastBuildDate>`,
    '    <ttl>360</ttl>',
    `    <atom:link href="${site}/feed.xml" rel="self" type="application/rss+xml"/>`,
    ...items,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}
