#!/usr/bin/env node
// Checks every built recipe page: prints on exactly one A4 page, Bring data present, no console errors.
// Needs Playwright (npm i -D playwright, or a global install). Run after tools/build.mjs:
//   node tools/check.mjs            -> report
//   node tools/check.mjs --shots    -> also writes phone/print screenshots to .shots/
import { createRequire } from 'node:module';
import { readdirSync, mkdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const shots = process.argv.includes('--shots');
const slugs = readdirSync(join(ROOT, 'recipes')).filter(f => f.endsWith('.json')).map(f => f.replace('.json', ''));
const b = await chromium.launch();
let bad = 0;
if (shots) mkdirSync(join(ROOT, '.shots'), { recursive: true });
for (const slug of ['', ...slugs]) {
  const url = pathToFileURL(join(ROOT, slug, 'index.html')).href;
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.evaluate(() => document.fonts.ready);
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  if (shots) await p.screenshot({ path: join(ROOT, '.shots', (slug || 'home') + '-phone.png'), fullPage: true });
  let pages = '-', ld = '-';
  if (slug) {
    const pdf = await p.pdf({ format: 'A4', printBackground: true });
    pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
    if (shots) { await p.emulateMedia({ media: 'print' }); await p.setViewportSize({ width: 794, height: 1123 }); await p.screenshot({ path: join(ROOT, '.shots', slug + '-print.png'), fullPage: true }); }
    ld = await p.evaluate(() => { const d = JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent); return d['@type'] === 'Recipe' && d.recipeIngredient.length ? d.recipeIngredient.length + ' Zutaten' : 'FEHLT'; });
  }
  const maxPages = slug ? (JSON.parse(readFileSync(join(ROOT, 'recipes', slug + '.json'), 'utf8')).printPages || 1) : 1;
  const ok = !errs.length && !overflow && (pages === '-' || pages <= maxPages) && ld !== 'FEHLT';
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${slug || '(Startseite)'}  A4-Seiten: ${pages}  Bring: ${ld}${overflow ? '  zu breit fürs Handy' : ''}${errs.length ? '  JS-Fehler: ' + errs.join('; ') : ''}`);
  await p.close();
}
await b.close();
process.exit(bad ? 1 : 0);
