import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Saved sample pages and synced data come from other people's websites, which
 * sometimes embed their own API keys (a calendar widget's Google Maps key, for
 * example). This repository is public, so none of that may be committed.
 */
const ROOT = path.resolve(import.meta.dirname, '../..');
const SCANNED = ['tests/fixtures', 'data'];

const PATTERNS: Array<[string, RegExp]> = [
  ['Google API key', /AIza[0-9A-Za-z_-]{35}/],
  ['AWS access key', /AKIA[0-9A-Z]{16}/],
  ['GitHub token', /gh[pousr]_[0-9A-Za-z]{36}/],
  ['Slack token', /xox[abprs]-[0-9A-Za-z-]{10,}/],
  ['Stripe live key', /[sr]k_live_[0-9A-Za-z]{16,}/],
  ['Private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
];

function filesUnder(dir: string): string[] {
  const full = path.join(ROOT, dir);
  try {
    statSync(full);
  } catch {
    return [];
  }
  return readdirSync(full, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name));
}

describe('committed fixtures and data', () => {
  const files = SCANNED.flatMap(filesUnder);

  it('finds files to scan', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it('contain no API keys or tokens', () => {
    const found: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const [label, pattern] of PATTERNS) {
        if (pattern.test(text)) found.push(`${label} in ${path.relative(ROOT, file)}`);
      }
    }
    expect(found).toEqual([]);
  });
});
