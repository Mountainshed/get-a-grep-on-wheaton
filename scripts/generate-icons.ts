/**
 * Generate the favicon and PWA icons from one SVG design.
 *   npm run icons
 * Outputs to public/: favicon.svg and icons/*.png. Commit the results.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { ROOT } from './lib/store.ts';

const BLUE = '#0a3a82';
const YELLOW = '#ffe45c';

/** Magnifying glass with a map pin in the lens. Drawn on a 512×512 canvas. */
const GLYPH = `
  <circle cx="222" cy="222" r="124" fill="none" stroke="${YELLOW}" stroke-width="44"/>
  <line x1="312" y1="312" x2="414" y2="414" stroke="${YELLOW}" stroke-width="58" stroke-linecap="round"/>
  <path d="M222 304c-18-30-58-62-58-104a58 58 0 0 1 116 0c0 42-40 74-58 104z" fill="#ffffff"/>
  <circle cx="222" cy="198" r="21" fill="${BLUE}"/>
`;

function svg({ rounded, scale }: { rounded: boolean; scale: number }): string {
  const background = rounded
    ? `<rect width="512" height="512" rx="112" fill="${BLUE}"/>`
    : `<rect width="512" height="512" fill="${BLUE}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">${background}<g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${GLYPH}</g></svg>`;
}

async function main() {
  const publicDir = path.join(ROOT, 'public');
  const iconsDir = path.join(publicDir, 'icons');
  await mkdir(iconsDir, { recursive: true });

  await writeFile(path.join(publicDir, 'favicon.svg'), `${svg({ rounded: true, scale: 1 })}\n`);

  const outputs: Array<{ file: string; size: number; rounded: boolean; scale: number }> = [
    { file: 'icon-192.png', size: 192, rounded: true, scale: 1 },
    { file: 'icon-512.png', size: 512, rounded: true, scale: 1 },
    // Maskable icons get cropped to a circle; keep the glyph inside the safe zone.
    { file: 'icon-maskable-512.png', size: 512, rounded: false, scale: 0.7 },
    // iOS rounds the corners itself.
    { file: 'apple-touch-icon.png', size: 180, rounded: false, scale: 0.86 },
  ];
  for (const out of outputs) {
    await sharp(Buffer.from(svg(out)))
      .resize(out.size, out.size)
      .png({ compressionLevel: 9 })
      .toFile(path.join(iconsDir, out.file));
    console.log(`wrote public/icons/${out.file}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
