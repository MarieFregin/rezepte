#!/usr/bin/env node
// Builds the whole site from recipes/*.json:
//   <slug>/index.html  one page per recipe (with schema.org Recipe data for Bring)
//   index.html         home page with search and tags
//   404.html, sitemap.xml
// Run: node tools/build.mjs   (no dependencies)
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://mariefregin.github.io/rezepte/';
const SITE_NAME = 'Maries Rezepte';

// ---------- helpers ----------
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const hash = f => createHash('sha1').update(readFileSync(join(ROOT, f))).digest('hex').slice(0, 8);
const V = { css: hash('assets/style.css'), js: hash('assets/app.js'), home: hash('assets/home.js') };

function fmtMin(m) {
  if (m < 60) return `${m} Min.`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} Std. ${r} Min.` : `${h} Std.`;
}
const iso = m => 'PT' + (Math.floor(m / 60) ? Math.floor(m / 60) + 'H' : '') + (m % 60 ? (m % 60) + 'M' : '') || 'PT0M';

const icons = readFileSync(join(ROOT, 'assets/icons.svg'), 'utf8');
const symbols = Object.fromEntries([...icons.matchAll(/<symbol id="([\w-]+)"[\s\S]*?<\/symbol>/g)].map(m => [m[1], m[0]]));
const sprite = ids => `<svg class="sprite" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${[...new Set(ids)].map(i => symbols[i]).join('')}</svg>`;
const ill = (id, cls = 'ill') => `<svg class="${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;

// Quantity "350 g", "ca. 1 l", "3–4 Zweige", "je 1 TL", "½ Bund" -> parts the page script can scale.
const FR = { '½': .5, '¼': .25, '¾': .75, '⅓': 1 / 3, '⅔': 2 / 3 };
function parseQ(q) {
  const m = /^((?:ca\.|je)\s+)?(\d+(?:[.,]\d+)?|[½¼¾⅓⅔])(?:\s*[–-]\s*(\d+(?:[.,]\d+)?))?(?:\s+(.*))?$/.exec(q.trim());
  if (!m) return null;
  const n = s => s == null ? null : (FR[s] ?? parseFloat(s.replace(',', '.')));
  return { pre: m[1] || '', a: n(m[2]), b: n(m[3]), unit: m[4] || '' };
}

// Step text: [10–15 Min.] marks a timer. Short times become tappable timers.
function timerMinutes(label) {
  const m = /(\d+(?:,\d+)?)(?:\s*[–-]\s*\d+(?:,\d+)?)?\s*(Min|Std)/.exec(label);
  if (!m) return null;
  const v = parseFloat(m[1].replace(',', '.')) * (m[2] === 'Std' ? 60 : 1);
  return v <= 6 * 60 ? v : null;
}
const stepHtml = t => esc(t).replace(/\[([^\]]+)\]/g, (_, l) => {
  const min = timerMinutes(l);
  return min ? `<button type="button" class="timer" data-min="${min}" aria-label="Timer ${esc(l)} starten">${l}</button>` : `<span class="timer">${l}</span>`;
});
const stepPlain = t => t.replace(/\[([^\]]+)\]/g, '$1');

// Printed source without a link: "Buchtitel, S. 18"
const bookRef = s => s.book + (s.page ? `, S. ${s.page}` : '');

function bringLines(it) {
  if (it.bring === false) return [];
  if (Array.isArray(it.bring)) return it.bring;
  if (typeof it.bring === 'string') return [it.bring];
  return [[(it.q || '').replace(/^ca\.\s*/, ''), it.name].filter(Boolean).join(' ')];
}
const bringUrl = (url, n) => `https://api.getbring.com/rest/bringrecipes/deeplink?url=${encodeURIComponent(url)}&source=web&baseQuantity=${n}&requestedQuantity=${n}`;

function autoTags(r) {
  const t = [...(r.tags || [])];
  if (r.time.prep + r.time.cook <= 45 && !t.includes('Schnell')) t.unshift('Schnell');
  return t;
}

// ---------- checks ----------
const problems = [];
function check(slug, r) {
  const need = ['name', 'short', 'lead', 'description', 'added', 'icon', 'servings', 'time', 'ingredients', 'steps', 'source'];
  for (const k of need) if (r[k] == null) problems.push(`${slug}: "${k}" fehlt`);
  if (!/^[a-z0-9-]+$/.test(slug)) problems.push(`${slug}: Dateiname nur a-z, 0-9 und Bindestriche`);
  for (const id of [r.icon, ...r.steps.map(s => s.icon)]) if (!symbols[id]) problems.push(`${slug}: Icon "${id}" gibt es nicht in assets/icons.svg`);
  // Allergies: no onions of any kind, no sun-dried tomatoes.
  // Only ingredient names and shopping lines count, so a note like "statt Zwiebel" is fine.
  const all = JSON.stringify(r.ingredients.flatMap(g => g.items.map(it => [it.name, it.bring]))).toLowerCase();
  if (/zwiebel|schalotte/.test(all)) problems.push(`${slug}: enthält Zwiebeln oder Schalotten (Allergie)`);
  if (/getrocknete\w* tomate|tomaten, getrocknet|soft-?tomate/.test(all)) problems.push(`${slug}: enthält getrocknete Tomaten (Allergie)`);
  for (const g of r.ingredients) for (const it of g.items) {
    if (it.q && !parseQ(it.q)) problems.push(`${slug}: Menge "${it.q}" nicht lesbar (Format: "350 g", "ca. 1 l", "3–4 Zweige")`);
  }
  if (!r.source.url && !r.source.book) problems.push(`${slug}: Quelle braucht eine url oder ein book (gedrucktes Kochbuch)`);
}

// ---------- page chrome ----------
const head = ({ title, desc, url, depth, extra = '' }) => `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${SITE_NAME}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}assets/share.png">
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#121a2b" media="(prefers-color-scheme: dark)">
<link rel="icon" href="${depth}assets/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${depth}assets/icon-180.png">
<link rel="manifest" href="${depth}manifest.webmanifest">
<link rel="preload" href="${depth}assets/fonts/bitter.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${depth}assets/style.css?v=${V.css}">
${extra}</head>`;

const masthead = depth => `<header class="mast"><a class="brand" href="${depth || './'}">${SITE_NAME}</a></header>`;

// ---------- recipe page ----------
// What the servings stepper counts: portions by default, or e.g. trays via "yield": { "one": "Blech", "many": "Bleche", "note": "ca. 60 Stück" }.
const unitOf = r => r.yield
  ? { one: r.yield.one, many: r.yield.many, less: `Ein ${r.yield.one} weniger`, more: `Ein ${r.yield.one} mehr` }
  : { one: 'Portion', many: 'Portionen', less: 'Eine Portion weniger', more: 'Eine Portion mehr' };
function recipePage(slug, r) {
  const y = unitOf(r);
  const url = `${SITE}${slug}/`;
  const total = r.time.prep + r.time.cook;
  const tags = autoTags(r);
  const ld = {
    '@context': 'https://schema.org', '@type': 'Recipe', url, name: r.name, description: r.description,
    author: { '@type': 'Organization', name: SITE_NAME }, datePublished: r.added,
    isBasedOn: r.source.url || { '@type': 'CreativeWork', name: `${r.source.title}, ${bookRef(r.source)}` },
    recipeYield: r.yield ? `${r.servings} ${r.servings === 1 ? y.one : y.many}${r.yield.note ? ` (${r.yield.note})` : ''}` : String(r.servings), prepTime: iso(r.time.prep), cookTime: iso(r.time.cook), totalTime: iso(total),
    recipeCategory: r.category, recipeCuisine: r.cuisine, keywords: tags.join(', '),
    recipeIngredient: r.ingredients.flatMap(g => g.items.flatMap(it => bringLines(it).map(l => (g.optional || it.optional) ? `${l} (optional)` : l))),
    recipeInstructions: r.steps.map(s => ({ '@type': 'HowToStep', text: `${s.title} ${stepPlain(s.text)}` })),
  };
  if (r.nutrition) ld.nutrition = { '@type': 'NutritionInformation', calories: `${r.nutrition.calories} kcal`, ...(r.nutrition.protein && { proteinContent: `${r.nutrition.protein} g` }) };
  if (r.video) ld.video = { '@type': 'VideoObject', name: r.video.name, description: 'Video zum Originalrezept', contentUrl: `https://www.youtube.com/watch?v=${r.video.youtube}`, embedUrl: `https://www.youtube.com/embed/${r.video.youtube}`, thumbnailUrl: `https://i.ytimg.com/vi/${r.video.youtube}/hqdefault.jpg`, uploadDate: r.video.uploadDate };
  if (ld.video && !ld.video.uploadDate) delete ld.video.uploadDate;
  if (r.photo) ld.image = SITE + r.photo.src;

  const item = it => {
    const p = it.q && parseQ(it.q);
    const qty = it.q ? `<span class="qty"${p ? ` data-a="${p.a}"${p.b != null ? ` data-b="${p.b}"` : ''} data-pre="${esc(p.pre)}" data-unit="${esc(p.unit)}"` : ''}>${esc(it.q)}</span> ` : '';
    const note = it.note ? (it.note.startsWith('(') ? ' ' : ', ') + `<span class="note-i">${esc(it.note)}</span>` : '';
    return `<li><label><input type="checkbox"><span class="ing">${qty}${esc(it.name)}${note}</span></label></li>`;
  };
  const facts = [
    `<div class="fact"><span class="k">Gesamt</span><span class="v">${fmtMin(total)}</span></div>`,
    r.time.active ? `<div class="fact"><span class="k">Aktiv</span><span class="v">${fmtMin(r.time.active)}</span></div>` : '',
    r.time.extra ? `<div class="fact"><span class="k">Vorher</span><span class="v">${esc(r.time.extra.replace(/^\+\s*/, ''))}</span></div>` : '',
    r.nutrition ? `<div class="fact"><span class="k">Pro Portion</span><span class="v">${r.nutrition.calories} kcal${r.nutrition.protein ? `, ${r.nutrition.protein} g Eiweiß` : ''}</span></div>` : '',
  ].join('');
  const src = r.source;
  const srcName = `${esc(src.title)}${src.by ? ` von ${esc(src.by)}` : ''}`;
  const credit = `Angepasst nach ${src.url ? `<a href="${esc(src.url)}">${srcName}</a>` : `„${srcName}“, ${esc(bookRef(src))}`}${src.remark ? ` (${esc(src.remark)})` : ''}.`;
  const icn = [r.icon, ...r.steps.map(s => s.icon)];

  return `${head({ title: `${r.name} – ${SITE_NAME}`, desc: r.description, url, depth: '../', extra: `<script type="application/ld+json">\n${JSON.stringify(ld, null, 2)}\n</script>\n` })}
<body class="recipe" data-slug="${slug}">
${sprite(icn)}
${masthead('../')}
<main class="wrap">
<a class="back" href="../">Alle Rezepte</a>
${r.photo ? `<figure class="photo no-print"><img src="../${esc(r.photo.src)}" alt="${esc(r.photo.alt)}" width="1200" height="${r.photo.h || 675}" decoding="async"><figcaption>Foto: ${r.photo.href ? `<a href="${esc(r.photo.href)}">${esc(r.photo.credit)}</a>` : esc(r.photo.credit)}</figcaption></figure>\n` : ''}<header class="hero">
${ill(r.icon, 'hero-ill')}
<div>
<h1>${esc(r.name)}</h1>
<p class="lead">${esc(r.lead)}</p>
<ul class="tags">${tags.map(t => `<li><a href="../?tag=${encodeURIComponent(t)}">${esc(t)}</a></li>`).join('')}</ul>
</div>
</header>
<div class="facts">
<div class="fact servings"><span class="k">${esc(y.many)}</span><span class="stepper"><button type="button" class="dec" aria-label="${esc(y.less)}">−</button><output id="servings" data-base="${r.servings}">${r.servings}</output><button type="button" class="inc" aria-label="${esc(y.more)}">+</button></span></div>
${facts}
</div>
<div class="actions">
<a class="btn primary" id="bring" data-page="${url}" href="${esc(bringUrl(url, r.servings))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6"/><circle cx="10" cy="20" r="1.4"/><circle cx="17" cy="20" r="1.4"/></svg>Zutaten in Bring!</a>
<button class="btn" id="print" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2"/><path d="M6 14h12v7H6z"/></svg>Drucken</button>
<button class="btn" id="wake" type="button" aria-pressed="false" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>Bildschirm bleibt an</button>
</div>
${r.early ? `<p class="early"><strong>Früh anfangen.</strong> ${esc(r.early)}</p>\n` : ''}<div class="grid">
<section class="ingredients" aria-labelledby="h-ing">
<h2 id="h-ing">Zutaten</h2>
<p class="scaled-note" hidden>Mengen für <span class="sn"></span> ${esc(y.many)} umgerechnet. Angaben in den Schritten gelten für ${r.servings}.</p>
${r.ingredients.map(g => `${g.group ? `<h3>${esc(g.group)}</h3>\n` : ''}<ul class="check">\n${g.items.map(item).join('\n')}\n</ul>`).join('\n')}
</section>
<section class="method" aria-labelledby="h-steps">
<h2 id="h-steps">Zubereitung <button id="reset" class="link no-print" type="button">Häkchen zurücksetzen</button></h2>
<p class="hint">Schritt antippen, wenn erledigt. Zeiten antippen startet einen Timer.</p>
<ol class="steps">
${r.steps.map(s => `<li>${ill(s.icon)}<strong>${esc(s.title)}</strong> ${stepHtml(s.text)}</li>`).join('\n')}
</ol>
</section>
</div>
${r.side || r.drink ? `<section class="pairing">
<h2>Dazu</h2>
${r.side ? `<p><strong>Beilage:</strong> ${esc(r.side)}${r.sideRecipe ? ` <a class="side-link" href="../${r.sideRecipe}/">Rezept: ${esc(NAMES[r.sideRecipe])}</a>` : ''}</p>` : ''}
${r.drink ? `<p><strong>Getränk:</strong> ${esc(r.drink)}</p>` : ''}
</section>` : ''}
${(r.notes || []).map(n => `<p class="aside">${esc(n)}</p>`).join('\n')}
${r.video ? `<details class="video-wrap no-print">
<summary>Video zum Originalrezept</summary>
<div class="video"><iframe data-src="https://www.youtube-nocookie.com/embed/${r.video.youtube}" title="${esc(r.video.name)}" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe></div>
</details>` : ''}
<p class="source">${credit}</p>
</main>
<div class="timerbar" id="timerbar" hidden role="status" aria-live="polite"></div>
<script src="../assets/app.js?v=${V.js}"></script>
</body>
</html>
`;
}

// ---------- home page ----------
function homePage(list) {
  // Category first (Hauptgericht, Beilage, Gebäck …), then the tags by how often they occur.
  const tagsOf = r => [...new Set([r.category, ...autoTags(r)].filter(Boolean))];
  const cats = [...new Set(list.map(x => x.r.category).filter(Boolean))];
  const counts = {};
  list.forEach(({ r }) => autoTags(r).forEach(t => counts[t] = (counts[t] || 0) + 1));
  const tags = [...cats.sort((a, b) => list.filter(x => x.r.category === b).length - list.filter(x => x.r.category === a).length),
    ...Object.keys(counts).filter(t => !cats.includes(t)).sort((a, b) => counts[b] - counts[a] || a.localeCompare(b, 'de'))];
  const cards = list.map(({ slug, r }, i) => {
    const t = tagsOf(r);
    const search = [r.name, r.short, r.cuisine, ...t, ...r.ingredients.flatMap(g => g.items.map(i => i.name))].join(' ').toLowerCase();
    const total = r.time.prep + r.time.cook;
    let pic;
    if (r.photo) {
      const thumb = r.photo.src.replace('assets/photos/', 'assets/photos/thumb/');
      const src = existsSync(join(ROOT, thumb)) ? thumb : r.photo.src;
      pic = `<img src="${esc(src)}" alt="" width="600" height="450"${i > 3 ? ' loading="lazy"' : ''} decoding="async">`;
    } else pic = ill(r.icon, 'card-ill');
    const amount = `${r.servings} ${esc(r.servings === 1 ? unitOf(r).one : unitOf(r).many)}`;
    return `<li data-tags="${esc(t.join('|'))}" data-search="${esc(search)}">
<a href="${slug}/"><span class="pic${r.photo ? '' : ' drawn'}">${pic}</span><span class="ct"><strong>${esc(r.name)}</strong><span class="cs">${esc(r.short)}</span><span class="cm"><span>${fmtMin(total)}</span><span class="cx">${amount}</span></span></span></a>
</li>`;
  }).join('\n');
  return `${head({ title: `${SITE_NAME} – meine Lieblingsrezepte`, desc: 'Meine Lieblingsrezepte, phone-tauglich zum Kochen, zum Ausdrucken und mit einem Tipp in die Bring!-Einkaufsliste.', url: SITE, depth: '' })}
<body class="home">
${sprite(list.map(x => x.r.icon))}
<main class="wrap">
<header class="home-head">
<h1>${SITE_NAME}</h1>
<p class="lead">Was ich gerne koche, und was als Nächstes dran ist.</p>
</header>
<div class="finder" role="search">
<label class="search"><span class="visually-hidden">Rezepte durchsuchen</span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg><input id="q" type="search" placeholder="Rezept oder Zutat suchen" autocomplete="off" enterkeyhint="search"></label>
<div class="filters" aria-label="Nach Stichwort filtern">${tags.map(t => `<button type="button" class="chip" aria-pressed="false" data-tag="${esc(t)}">${esc(t)}</button>`).join('')}</div>
</div>
<p class="count" id="count" aria-live="polite">${list.length} Rezepte</p>
<ul class="cards" id="cards">
${cards}
</ul>
${list.length ? '' : '<p class="empty">Noch keine Rezepte. Das erste kommt bald.</p>\n'}<p class="empty" id="empty" hidden>Nichts gefunden. Anderen Suchbegriff probieren oder <button type="button" class="link" id="clear">Filter löschen</button>.</p>
</main>
<script src="assets/home.js?v=${V.home}"></script>
</body>
</html>
`;
}

const notFound = () => `${head({ title: `Nicht gefunden – ${SITE_NAME}`, desc: 'Diese Seite gibt es nicht.', url: SITE + '404.html', depth: '/rezepte/' })}
<body>
${masthead('/rezepte/')}
<main class="wrap"><h1>Diese Seite gibt es nicht</h1><p class="lead">Vielleicht wurde das Rezept umbenannt. Alle Rezepte stehen auf der <a href="/rezepte/">Startseite</a>.</p></main>
</body>
</html>
`;

// ---------- run ----------
const files = readdirSync(join(ROOT, 'recipes')).filter(f => f.endsWith('.json')).sort();
const list = files.map(f => {
  const slug = f.replace(/\.json$/, '');
  let r;
  try { r = JSON.parse(readFileSync(join(ROOT, 'recipes', f), 'utf8')); }
  catch (e) { problems.push(`${slug}: kein gültiges JSON (${e.message})`); return null; }
  check(slug, r);
  return { slug, r };
}).filter(Boolean);

const NAMES = Object.fromEntries(list.map(({ slug, r }) => [slug, r.name]));
for (const { slug, r } of list) if (r.sideRecipe && !NAMES[r.sideRecipe]) problems.push(`${slug}: sideRecipe "${r.sideRecipe}" gibt es nicht`);

if (problems.length) { console.error('Build abgebrochen:\n  ' + problems.join('\n  ')); process.exit(1); }

list.sort((a, b) => b.r.added.localeCompare(a.r.added) || a.r.name.localeCompare(b.r.name, 'de'));
for (const { slug, r } of list) {
  const dir = join(ROOT, slug);
  if (!existsSync(dir)) mkdirSync(dir);
  writeFileSync(join(dir, 'index.html'), recipePage(slug, r));
}
writeFileSync(join(ROOT, 'index.html'), homePage(list));
writeFileSync(join(ROOT, '404.html'), notFound());
writeFileSync(join(ROOT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n<url><loc>${SITE}</loc></url>\n${list.map(({ slug }) => `<url><loc>${SITE}${slug}/</loc></url>`).join('\n')}\n</urlset>\n`);
console.log(`Gebaut: ${list.length} Rezepte (${list.map(x => x.slug).join(', ')})`);
