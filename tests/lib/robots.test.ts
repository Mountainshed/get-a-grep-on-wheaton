import { describe, expect, it } from 'vitest';
import { isAllowed, parseRobots } from '../../scripts/lib/robots.ts';

// Real rules from the sites this project reads (December 2026).
const TOK = `User-agent: *
Disallow: /calendar/action*
Disallow: /events/action*
Allow: /*.css
Allow: /*.js
Disallow: /*?
Crawl-delay: 10`;

const PARKS = `User-agent: *
Allow: /wp-content/uploads/
Disallow: /wp-content/plugins/
Disallow: /wp-admin/`;

const CHAMBER = `User-agent: *
Disallow: /wp-admin/
Allow: /wp-admin/admin-ajax.php`;

describe('robots.txt', () => {
  it('blocks query strings on tok.md.gov but allows month pages', () => {
    const policy = parseRobots(TOK, 'GetAGrepOnWheaton');
    expect(policy.crawlDelaySeconds).toBe(10);
    expect(isAllowed(policy, '/event/month/2027-01/')).toBe(true);
    expect(isAllowed(policy, '/event/month/2027-01/?shortcode=abc')).toBe(false);
    expect(isAllowed(policy, '/wp-json/tribe/events/v1/events?page=2')).toBe(false);
  });

  it('blocks admin-ajax on Montgomery Parks', () => {
    const policy = parseRobots(PARKS, 'GetAGrepOnWheaton');
    expect(isAllowed(policy, '/wp-admin/admin-ajax.php')).toBe(false);
    expect(isAllowed(policy, '/parks-and-trails/brookside-gardens/')).toBe(true);
  });

  it('lets a longer Allow override a Disallow', () => {
    const policy = parseRobots(CHAMBER, 'GetAGrepOnWheaton');
    expect(isAllowed(policy, '/wp-admin/admin-ajax.php')).toBe(true);
    expect(isAllowed(policy, '/wp-admin/options.php')).toBe(false);
  });

  it('supports $ anchors and agent-specific groups', () => {
    const policy = parseRobots(
      `User-agent: *\nDisallow: /\n\nUser-agent: GetAGrepOnWheaton\nAllow: /$\nDisallow: /private`,
      'Mozilla/5.0 (compatible; GetAGrepOnWheaton/1.0)',
    );
    expect(isAllowed(policy, '/')).toBe(true);
    expect(isAllowed(policy, '/private/x')).toBe(false);
    expect(isAllowed(policy, '/public')).toBe(true);
  });
});
