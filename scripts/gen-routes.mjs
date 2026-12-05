// Quét app/**/page.tsx và sinh lib/routes-manifest.ts — danh sách các đường dẫn ĐÃ có trang.
// Dùng để chặn điều hướng vào trang chưa phát triển (hiện popup thay vì 404). Tự chạy trước `dev` và `build`.
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const OUT = join(ROOT, 'lib', 'routes-manifest.ts');

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else if (/^page\.(tsx|ts|jsx|js|mdx)$/.test(e.name)) out.push(p);
  }
  return out;
}
export function buildPatterns(root = ROOT) {
  const app = join(root, 'app'), set = new Set();
  for (const f of walk(app)) {
    const segs = relative(app, join(f, '..')).split(sep).filter(Boolean).filter(s => !/^\(.*\)$/.test(s) && !s.startsWith('@') && !s.startsWith('_'));
    set.add('/' + segs.join('/'));
  }
  return [...set].sort();
}
export function render(patterns) {
  return `// TỰ SINH bởi scripts/gen-routes.mjs (chạy tự động trước dev/build) — đừng sửa tay.\nexport const ROUTE_PATTERNS: string[] = ${JSON.stringify(patterns, null, 2)};\n`;
}
export function generate(root = ROOT) { const text = render(buildPatterns(root)); if (!existsSync(OUT) || readFileSync(OUT, 'utf8') !== text) writeFileSync(OUT, text); return text; }
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) { generate(); console.log('routes-manifest: ' + buildPatterns().length + ' trang'); }
