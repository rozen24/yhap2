import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

function findPackage(name: string): string {
  let dir = __dirname;
  for (let i = 0; i < 8; i++) {
    const candidate = join(dir, 'node_modules', name);
    if (existsSync(candidate)) return candidate;
    dir = dirname(dir);
  }
  throw new Error(`Package ${name} is not installed (npm install in apps/api)`);
}

function inline(pkg: string, cssFile: string, family: string): string {
  const dir = findPackage(pkg);
  const css = readFileSync(join(dir, cssFile), 'utf8').replace(/font-family:\s*'[^']+'/, `font-family: '${family}'`);
  return css.replace(/src:[^;]+;/, (src) => {
    const url = src.match(/url\(([^)]+\.woff2)\)/)?.[1];
    if (!url) return src;
    const data = readFileSync(join(dir, url.replace(/^\.\//, ''))).toString('base64');
    return `src: url(data:font/woff2;base64,${data}) format('woff2');`;
  });
}

let cached: string | undefined;

/**
 * @font-face rules with the Bengali fonts embedded as data URIs, so certificates render the same
 * on every server (and in headless Chrome) without reaching the internet.
 * Latin and Bengali are separate families; the CSS font stack falls back glyph by glyph.
 */
export function certificateFontCss(): string {
  if (cached) return cached;
  const parts: string[] = [];
  for (const w of [400, 600, 700]) {
    parts.push(inline('@fontsource/hind-siliguri', `latin-${w}.css`, 'YHAP Sans Latin'));
    parts.push(inline('@fontsource/hind-siliguri', `bengali-${w}.css`, 'YHAP Sans Bengali'));
  }
  parts.push(inline('@fontsource/noto-serif-bengali', 'latin-700.css', 'YHAP Serif Latin'));
  parts.push(inline('@fontsource/noto-serif-bengali', 'bengali-700.css', 'YHAP Serif Bengali'));
  return (cached = parts.join('\n'));
}
