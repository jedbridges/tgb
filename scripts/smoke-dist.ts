/** Post-build assertions on dist/. Fails the build on silent misconfiguration. */
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pageTag } from '../src/lib/amazon-tags';

/*
 * This runs as its own process, so it cannot inherit what astro.config resolved. It reads
 * the same .env file rather than trusting the shell, which is what lets the origin be
 * declared in exactly one place.
 */
for (const line of existsSync('.env') ? readFileSync('.env', 'utf8').split('\n') : []) {
  const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
}

const dist = 'dist';
const fail = (m: string) => { console.error(`✗ ${m}`); process.exitCode = 1; };
const ok = (m: string) => console.log(`✓ ${m}`);
if (!existsSync(dist)) { fail('dist/ missing'); process.exit(1); }

function walk(dir: string, out: string[] = []) {
  for (const f of readdirSync(dir)) { const p = join(dir, f); statSync(p).isDirectory() ? walk(p, out) : p.endsWith('.html') && out.push(p); }
  return out;
}
const pages = walk(dist);
ok(`${pages.length} html pages`);
for (const f of ['index.html', '404.html', 'sitemap-index.xml']) existsSync(join(dist, f)) ? ok(f) : fail(`${f} missing`);

const tag = process.env.AMAZON_ASSOCIATE_TAG?.trim();
const shop = process.env.BOOKSHOP_AFFILIATE_ID?.trim();
const books = pages.filter((p) => /\/books\/[^/]+\/index\.html$/.test(p));
let jsonldBad = 0, tagBad = 0, shopBad = 0, imgBad = 0;
for (const p of books) {
  const html = readFileSync(p, 'utf8');
  const lds = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  try { lds.forEach((m) => JSON.parse(m[1])); if (!lds.some((m) => m[1].includes('"Book"'))) jsonldBad++; } catch { jsonldBad++; }
  if (tag && !html.includes(`tag=${pageTag(tag, 'guides')}`)) tagBad++;
  if (shop && !html.includes(`bookshop.org/a/${shop}/`) && !html.includes(`affiliate=${shop}`)) shopBad++;
  for (const img of html.matchAll(/<img\b[^>]*>/g)) if (!/\bwidth=/.test(img[0]) || !/\bheight=/.test(img[0])) imgBad++;
}
books.length ? ok(`${books.length} book pages`) : console.log('· no book pages yet');
// Internal links tell search which guides matter, so a guide that no other guide links to
// is reachable only from author, shelf and programme pages. This is a number to watch, not
// a gate: it is reported on every build so a change that strands guides shows up here.
{
  const slugOf = (p: string) => /\/books\/([^/]+)\/index\.html$/.exec(p)![1];
  const indexable = new Set<string>();
  const linkedFrom = new Map<string, Set<string>>();
  for (const p of books) {
    const html = readFileSync(p, 'utf8');
    const me = slugOf(p);
    if (!/<meta name="robots" content="noindex/.test(html)) indexable.add(me);
    for (const m of html.matchAll(/href="(?:https?:\/\/[^/"]+)?\/books\/([^/"#?]+)\/?["#?]/g)) {
      if (m[1] === me) continue;
      (linkedFrom.get(m[1]) ?? linkedFrom.set(m[1], new Set()).get(m[1])!).add(me);
    }
  }
  const stranded = [...indexable].filter((s) => ![...(linkedFrom.get(s) ?? [])].some((from) => indexable.has(from)));
  if (books.length) ok(`${stranded.length} of ${indexable.size} indexable guide pages are linked from no other guide page`);
}
jsonldBad ? fail(`${jsonldBad} book pages with missing/invalid Book JSON-LD`) : books.length && ok('Book JSON-LD present and valid');
tagBad ? fail(`${tagBad} book pages missing affiliate tag`) : tag && ok('Amazon tag on every book page');
shopBad ? fail(`${shopBad} book pages missing the Bookshop affiliate id`) : shop && ok('Bookshop id on every book page');
// Analytics is the only way to know which page earned a click, so a build that thinks it
// has analytics and does not is worth catching here rather than in three months of blank
// reports. Both halves are checked: the tag that loads GA4, and the listener that reports
// an affiliate click to it.
const ga = process.env.PUBLIC_GA4_ID?.trim();
if (ga) {
  const home = readFileSync(join(dist, 'index.html'), 'utf8');
  if (!home.includes(ga)) fail(`PUBLIC_GA4_ID is set but ${ga} does not appear in the built pages`);
  else {
    const scripts = existsSync(join(dist, '_astro'))
      ? readdirSync(join(dist, '_astro')).filter((f) => f.endsWith('.js'))
        .map((f) => readFileSync(join(dist, '_astro', f), 'utf8')).join('')
      : '';
    scripts.includes('affiliate_click')
      ? ok(`analytics ${ga}, with affiliate click tracking`)
      : fail('GA4 is configured but the affiliate click listener is not in the bundle');
  }
}

// A workers.dev URL is only wrong when it is NOT the configured origin, i.e. a stale hardcode
// left behind after moving to a custom domain.
const site = (process.env.SITE_URL ?? '').trim();
if (!site.includes('workers.dev')) {
  const stale = pages.filter((p) => readFileSync(p, 'utf8').includes('workers.dev'));
  if (stale.length) fail(`${stale.length} pages reference workers.dev but SITE_URL is ${site || '(unset)'}`);
  else ok('no stale workers.dev references');
} else {
  ok(`origin is ${site}`);
}
/*
 * The origin has to be declared, not defaulted.
 *
 * This check used to be skipped whenever SITE_URL was unset, which is precisely the case
 * that goes wrong: astro.config falls back to the dev origin, the build succeeds, and the
 * deployed site tells every crawler and every share preview that it lives on localhost.
 * That shipped. An unset origin is now a failure, and the fallback is only ever a
 * convenience for `astro dev`.
 */
if (!site) {
  fail(
    'SITE_URL is unset, so every canonical, sitemap entry and share image in this build ' +
    'points at the dev origin. Copy .env.example to .env, or set it in the environment.',
  );
} else {
  const bad = pages.filter((p) => { const h = readFileSync(p, 'utf8'); const m = h.match(/<link rel="canonical" href="([^"]+)"/); return m && !m[1].startsWith(site); });
  bad.length ? fail(`${bad.length} pages have a canonical outside ${site}`) : ok('canonicals match the configured origin');

  // The share image is the one absolute URL a reader never sees until it is already wrong.
  const ogBad = pages.filter((p) => { const m = readFileSync(p, 'utf8').match(/property="og:image" content="([^"]+)"/); return m && !m[1].startsWith(site); });
  ogBad.length ? fail(`${ogBad.length} pages have an og:image outside ${site}`) : ok('share images are on the configured origin');

  // And nothing anywhere may still name a dev origin.
  if (!/localhost|127\.0\.0\.1/.test(site)) {
    const devRefs = pages.filter((p) => /localhost:\d+|127\.0\.0\.1/.test(readFileSync(p, 'utf8')));
    devRefs.length
      ? fail(`${devRefs.length} pages still reference a dev origin, e.g. ${devRefs[0]}`)
      : ok('no dev origins in the build');
  }
  const sitemap = join(dist, 'sitemap-0.xml');
  if (existsSync(sitemap) && !readFileSync(sitemap, 'utf8').includes(`<loc>${site}`)) {
    fail(`sitemap-0.xml does not use ${site}`);
  } else if (existsSync(sitemap)) ok('sitemap uses the configured origin');
}
/*
 * Search-facing structure. Each check guards a change made to earn search traffic, and
 * each fails quietly in the browser if it regresses, so it is caught here instead.
 */
{
  const noindexed = new Set<string>();
  let titleLong = 0, picksMissing = 0, guided = 0, placementMissing = 0;
  const pathOf = (p: string) => '/' + p.slice(dist.length + 1).replace(/index\.html$/, '');
  for (const p of pages) {
    const html = readFileSync(p, 'utf8');
    if (/<meta name="robots" content="noindex/.test(html)) noindexed.add(pathOf(p));
    const title = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '';
    // Entities count as one character on a results page. Only the search-shaped titles
    // on book and program pages are held to this: a work whose own name is longer than a
    // results line is allowed its name, and text-section titles are named by their source.
    const appended = /: (Guide and )?Best (Translation|Edition)$|: All \d+ Books in Order$/.test(title);
    if (!noindexed.has(pathOf(p)) && appended && title.replace(/&[a-z#0-9]+;/gi, 'x').length > 70) titleLong++;
    if (/data-affiliate=/.test(html) && /<a [^>]*data-affiliate=(?![^>]*data-placement=)[^>]*>/.test(html)) placementMissing++;
    if (books.includes(p) && !noindexed.has(pathOf(p))) {
      guided++;
      // Every guided page with a named edition should answer "which translation".
      if (/Our pick|No edition recommended yet/.test(html) === false) picksMissing++;
    }
  }
  // Author pages: the Person carries a description of at least a short sentence, and an author with a guided work has an
  // ItemList whose every URL is a page that was built.
  {
    let bad = 0, checked = 0, example = '';
    for (const p of pages) {
      const path = pathOf(p);
      if (!/^\/authors\/[^/]+\/$/.test(path) || noindexed.has(path)) continue;
      checked++;
      const html = readFileSync(p, 'utf8');
      const nodes = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
        .flatMap((m) => { const j = JSON.parse(m[1]); return Array.isArray(j) ? j : [j]; });
      const person = nodes.find((n) => n['@type'] === 'Person');
      const list = nodes.find((n) => n['@type'] === 'ItemList');
      const guidedLinks = new Set([...html.matchAll(/href="(?:https?:\/\/[^/"]+)?(\/books\/[^/"#?]+\/)"/g)].map((m) => m[1]));
      const why = !person?.description ? 'Person without description'
        : person.description.length < 40 ? 'Person description cut short'
        : list && !list.itemListElement.every((i: { url: string }) => existsSync(join(dist, new URL(i.url).pathname, 'index.html'))) ? 'ItemList url not built'
        : !list && [...guidedLinks].some((l) => books.some((b) => pathOf(b) === l) && !noindexed.has(l)) ? 'ItemList missing' : '';
      if (why) { bad++; example ||= `${path} (${why})`; }
    }
    bad ? fail(`${bad} of ${checked} author pages fail structured data, e.g. ${example}`) : checked && ok(`${checked} author pages carry Person description and ItemList`);
  }
  titleLong ? fail(`${titleLong} indexable pages have a <title> over 70 characters`) : ok('titles fit a results page');
  picksMissing ? fail(`${picksMissing} guided book pages have no "Which translation" section`) : ok(`${guided} guided book pages answer which translation`);
  placementMissing ? fail(`${placementMissing} pages have affiliate links without data-placement`) : ok('every affiliate link says where it sits');

  // The sitemap and the robots tag must agree, or search is told two things at once.
  const sm = join(dist, 'sitemap-0.xml');
  if (existsSync(sm) && site) {
    const listed = new Set([...readFileSync(sm, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname));
    const both = [...noindexed].filter((u) => listed.has(u));
    both.length ? fail(`${both.length} noindexed pages are in the sitemap, e.g. ${both[0]}`) : ok('no noindexed page is in the sitemap');
  }

  /*
   * What a results page shows is the title and the description, so an indexable page needs
   * both, and needs them to differ from every other page's. "Indexable" is what the sitemap
   * lists and the robots tag allows, which leaves out stubs, bare text pages and noindexed
   * pages without restating those rules here. A page that can only be fixed by writing new
   * prose goes in METADATA_ALLOWED by path, with the reason beside it.
   */
  if (existsSync(sm) && site) {
    // Hand-written one-line descriptions that miss the limits. Changing them means writing
    // new prose, which the builder does not do; the chairman decides (see the PR).
    const METADATA_ALLOWED: Record<string, string> = {
      '/books/': 'static description, 161 characters',
      '/free/': 'static description, over 160 characters',
      '/programs/': 'static description, over 160 characters',
      '/disclosure/': 'static description, under 70 characters',
      '/privacy/': 'static description, under 70 characters',
    };
    const listed = [...readFileSync(sm, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
    const unesc = (s: string) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    const byTitle = new Map<string, string[]>();
    const byDesc = new Map<string, string[]>();
    const problems: string[] = [];
    let checked = 0;
    for (const path of listed) {
      const file = join(dist, path, 'index.html');
      if (!existsSync(file) || noindexed.has(path) || path in METADATA_ALLOWED) continue;
      checked++;
      const html = readFileSync(file, 'utf8');
      const title = unesc(html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '');
      const rawDesc = html.match(/<meta name="description" content="([^"]*)"/)?.[1];
      if (rawDesc === undefined) { problems.push(`${path}: no meta description`); continue; }
      const desc = unesc(rawDesc);
      if (desc !== desc.trimStart()) problems.push(`${path}: description starts with whitespace`);
      else if (desc.trim().length < 70) problems.push(`${path}: description is ${desc.trim().length} characters, under 70`);
      else if (desc.trim().length > 160) problems.push(`${path}: description is ${desc.trim().length} characters, over 160`);
      (byTitle.get(title) ?? byTitle.set(title, []).get(title)!).push(path);
      (byDesc.get(desc.trim()) ?? byDesc.set(desc.trim(), []).get(desc.trim())!).push(path);
    }
    for (const [t, ps] of byTitle) if (ps.length > 1) problems.push(`${ps.length} pages share the title "${t}", e.g. ${ps.slice(0, 2).join(' and ')}`);
    for (const [d, ps] of byDesc) if (ps.length > 1) problems.push(`${ps.length} pages share one description, e.g. ${ps.slice(0, 2).join(' and ')}`);
    if (problems.length) {
      fail(`${problems.length} title or description problems on indexable pages`);
      const shown = process.env.SMOKE_ALL ? problems.length : 25;
      for (const q of problems.slice(0, shown)) console.error(`  ${q}`);
      if (problems.length > shown) console.error(`  ... and ${problems.length - shown} more (SMOKE_ALL=1 lists them all)`);
    } else ok(`${checked} indexable pages have a distinct title and a 70 to 160 character description`);
  }

  // Finder duplicates ("type 2.astro", "satoshi-400 2.woff2") once shipped as public pages.
  const dupes: string[] = [];
  const scan = (dir: string) => { for (const f of readdirSync(dir)) { const q = join(dir, f); if (/ \d+(\.[a-z0-9]+)?$/i.test(f)) dupes.push(q); if (statSync(q).isDirectory()) scan(q); } };
  scan(dist);
  dupes.length ? fail(`${dupes.length} Finder duplicate files in dist, e.g. ${dupes[0]}`) : ok('no Finder duplicates in dist');
  /* The seal.
     Three things that have each been broken once and are invisible when they break.
     A filter element inside this markup is the one that matters: an SVG filter with
     anything animating inside it is re-run on the CPU every frame, and that combination
     held this page at six frames a second in Safari. Nothing in the seal needs one, so
     the build refuses one. The other two catch a legend that silently lost its Greek,
     which would fall back to a system serif mid-word, and a relief that lost its
     placements, which would ship a blank disc. */
  const home = readFileSync(join(dist, 'index.html'), 'utf8');
  const sealMarkup = home.match(/<div class="seal[^"]*"[^>]*data-seal[\s\S]*?<\/svg>/)?.[0] ?? '';
  if (!sealMarkup) fail('the seal is missing from the home page');
  else {
    sealMarkup.includes('<filter') ? fail('the seal contains an SVG filter: see Seal.astro on why that is banned') : ok('seal carries no SVG filter');
    const uses = (sealMarkup.match(/href="#sg/g) ?? []).length;
    uses >= 50 ? ok(`seal legend has ${uses} glyph placements`) : fail(`seal legend has only ${uses} glyph placements`);
    const greek = ['923', '927', '915', '931'].filter((c) => sealMarkup.includes(`id="sg${c}"`));
    greek.length === 4 ? ok('seal legend keeps its Greek') : fail(`seal legend is missing Greek glyphs (${4 - greek.length} of 4)`);
  }

  existsSync(join(dist, 'favicon.ico')) ? ok('favicon.ico present') : fail('favicon.ico missing');

  /*
   * The free page sends readers to other people's sites, which is a promise about what is
   * on the other end. Only the four public domain libraries, only over https, and never
   * marked sponsored: a free text is not an affiliate link and must not look like one.
   */
  const freePage = join(dist, 'free', 'index.html');
  if (existsSync(freePage)) {
    const html = readFileSync(freePage, 'utf8');
    const ALLOWED = ['standardebooks.org', 'www.gutenberg.org', 'en.wikisource.org', 'archive.org'];
    const bad: string[] = [];
    for (const m of html.matchAll(/<a\b[^>]*data-free=[^>]*>/g)) {
      const href = /href="([^"]+)"/.exec(m[0])?.[1] ?? '';
      const external = /^https?:/.test(href);
      if (external && (!href.startsWith('https://') || !ALLOWED.includes(new URL(href).host))) bad.push(href);
      if (/rel="[^"]*sponsored/.test(m[0])) bad.push(`${href} (marked sponsored)`);
    }
    bad.length ? fail(`${bad.length} bad free links, e.g. ${bad[0]}`) : ok('free links go to the public domain libraries only');
    /^\/free\/$/.test('/free/') && pathOf(freePage) === '/free/' && !noindexed.has('/free/')
      ? ok('/free/ is indexable')
      : fail('/free/ is noindexed');
  } else {
    fail('/free/ missing');
  }
}
if (process.exitCode) process.exit(1);
