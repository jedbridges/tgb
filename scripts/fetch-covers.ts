/**
 * Fetch cover images from Open Library for works that declare cover.source: openlibrary,
 * normalise with sharp, commit to src/assets/covers/{slug}.jpg, and write spine colours to covers.json.
 *   npx tsx scripts/fetch-covers.ts [--force] [--from-isbn] [--match-edition] [slug ...]
 */
import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync, unlinkSync } from 'node:fs';
import { parse } from 'yaml';
import sharp from 'sharp';

const OUT = 'src/assets/covers';
const META = 'src/assets/covers.json';
mkdirSync(OUT, { recursive: true });
const args = process.argv.slice(2);
const force = args.includes('--force');
/*
 * --from-isbn: adopt real cover art for works that are still on a generated cover but now
 * carry a recommended-edition ISBN. On a hit the frontmatter is flipped to openlibrary so
 * the work keeps the image from then on; on a miss it stays generated, which is a perfectly
 * good outcome and not a failure.
 */
const fromIsbn = args.includes('--from-isbn');
/*
 * --match-edition: make the jacket the edition the guide recommends. Where a recommended
 * ISBN differs from cover.isbn13 (a later ISBN correction does not move the cover), fetch the
 * recommended edition's image through the same gate as any other fetch plus a title-page check, and point the cover
 * at it; where Open Library has none, fall back to the generated cover instead of keeping
 * another edition's jacket. Hand-placed covers (manual, archive) are left alone.
 */
const matchEdition = args.includes('--match-edition');
const only = new Set(args.filter((a) => !a.startsWith('--')));
const meta: Record<string, any> = existsSync(META) ? JSON.parse(readFileSync(META, 'utf8')) : {};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function fm(file: string) { const m = readFileSync(file, 'utf8').match(/^---\n([\s\S]*?)\n---/); return m ? parse(m[1]) : null; }
const luminance = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

async function fetchCover(keys: { kind: 'id' | 'olid' | 'isbn'; value: string }[], rejectTitlePages = false): Promise<Buffer | null> {
  for (const k of keys) {
    if (k.kind === 'isbn' && REJECTED.has(k.value)) continue;
    const url = `https://covers.openlibrary.org/b/${k.kind}/${k.value}-L.jpg?default=false`;
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'the-great-books/1.0 (cover cache build)' } });
      if (k.kind === 'isbn') await sleep(3500); // isbn lookups are rate limited
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 2000) continue;
      const m = await sharp(buf).metadata();
      if (!m.width || m.width < 280) continue;
      if (rejectTitlePages && await paleShare(buf) > TITLE_PAGE) { console.log(`  skip  ${k.value}: a title page, not a jacket`); continue; }
      return buf;
    } catch { /* try next */ }
  }
  return null;
}

/**
 * Is this image a jacket, or a scanned title page? Open Library holds both under one ISBN.
 * A title page is paper with thin type: white or cream with no saturation. Counting every
 * pale, unsaturated pixel (not only paper-white, which misses cream) separates the two,
 * since a jacket that is mostly pale still carries colour or a picture.
 */
async function paleShare(buf: Buffer): Promise<number> {
  const { data, info } = await sharp(buf).resize(64, 96, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  const n = info.width * info.height, ch = info.channels;
  let pale = 0;
  for (let i = 0; i < n; i++) {
    const r = data[i * ch], g = data[i * ch + 1], b = data[i * ch + 2];
    if (Math.min(r, g, b) > 165 && Math.max(r, g, b) - Math.min(r, g, b) < 50) pale++;
  }
  return pale / n;
}
const TITLE_PAGE = 0.5;

/**
 * ISBNs whose Open Library image was looked at and thrown out: a library's barcode or a
 * rental sticker across the jacket, a blank board, a bare title page, a screenshot of a web
 * page. No statistic catches these, so they are listed, and the work keeps its generated
 * cover. Delete a line once Open Library has a clean jacket for that ISBN.
 */
const REJECTED = new Set([
  '9780521479042', // conway-principles-of-the-most-ancient-and-modern-philosophy
  '9780140439441', // dickens-david-copperfield
  '9781854593726', // dryden-all-for-love
  '9780802141323', // fanon-wretched-of-the-earth
  '9780743273565', // fitzgerald-great-gatsby
  '9781107604636', // hardy-mathematicians-apology
  '9780061627019', // heidegger-what-is-metaphysics
  '9780140444513', // hippocrates-works
  '9780521348928', // kant-critique-of-judgment
  '9781107401068', // kant-groundwork-of-the-metaphysics-of-morals
  '9780486646244', // lavoisier-elements-of-chemistry
  '9780684826806', // levi-if-this-is-a-man
  '9780140447965', // lucretius-on-the-nature-of-things
  '9780679772873', // mann-magic-mountain
  '9780140445688', // marx-capital
  '9780226671109', // plato-laws
  '9780872201583', // plato-theaetetus
  '9780140448153', // presocratics-fragments
  '9780679600060', // proust-in-search-of-lost-time
  '9780415474443', // russell-human-knowledge
  '9780743482745', // shakespeare-julius-caesar
  '9780393241754', // sor-juana-selected-works
  '9780141439495', // swift-gullivers-travels
  '9780674706255', // william-james-principles-of-psychology
]);

/** Normalised word overlap, for deciding which work an anthology cover belongs to. */
const normTitle = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const STOP = new Set(['the', 'a', 'an', 'of', 'and', 'or', 'on', 'in', 'to', 'vol', 'volume']);
function affinity(a: string, b: string): number {
  const x = normTitle(a).split(' ').filter((w) => w && !STOP.has(w));
  const y = new Set(normTitle(b).split(' ').filter(Boolean));
  return x.length ? x.filter((w) => y.has(w)).length / x.length : 0;
}

/**
 * One ISBN, one cover, one work.
 *
 * Twenty-six of these ISBNs are anthologies that several works share, and handing the same
 * jacket to eight Aristotle treatises puts eight identical books on one shelf. The image
 * goes to whichever of them the edition is most plausibly *of*, by title, and only when
 * that is clear; the rest keep a generated cover, which at least names the work it is for.
 */
function resolveSharing(cands: { slug: string; isbn: string; work: string; edTitle: string }[]) {
  const byIsbn = new Map<string, typeof cands>();
  for (const c of cands) byIsbn.set(c.isbn, [...(byIsbn.get(c.isbn) ?? []), c]);
  const winners: typeof cands = [];
  let ceded = 0;
  for (const group of byIsbn.values()) {
    if (group.length === 1) { winners.push(group[0]); continue; }
    const scored = group.map((c) => ({ c, a: affinity(c.work, c.edTitle) })).sort((x, y) => y.a - x.a);
    if (scored[0].a >= 0.5 && scored[0].a > (scored[1]?.a ?? 0)) { winners.push(scored[0].c); ceded += group.length - 1; }
    else ceded += group.length;
  }
  return { winners, ceded };
}

/**
 * Flip a generated cover to openlibrary, in place, without touching anything else.
 *
 * Two shapes exist in the content, the flow form on one line and a block with the keys
 * indented under it, so both are matched and the whole declaration is replaced. Earlier in
 * this project a regex that matched only a block's first line orphaned its children and
 * corrupted six files, which is why this refuses outright rather than guessing when it
 * meets a third shape.
 */
function adopt(file: string, isbn: string | null) {
  const raw = readFileSync(file, 'utf8');
  const flow = /^cover:[ \t]*\{[^}]*\}[ \t]*$/m;
  const block = /^cover:[ \t]*\n(?:[ \t]+\S.*\n?)+/m;
  const replacement = isbn ? `cover: { source: openlibrary, isbn13: "${isbn}" }` : 'cover: { source: generated }';
  if (flow.test(raw)) writeFileSync(file, raw.replace(flow, replacement));
  else if (block.test(raw)) writeFileSync(file, raw.replace(block, `${replacement}\n`));
  else throw new Error(`${file}: cover declaration is in a shape this does not know how to rewrite`);
}

async function main() {
  const files = readdirSync('src/content/works').filter((f) => f.endsWith('.md'));

  if (matchEdition) {
    let fixed = 0, fellBack = 0;
    for (const f of files) {
      const slug = f.replace(/\.md$/, '');
      if (only.size && !only.has(slug)) continue;
      const file = `src/content/works/${f}`;
      const d = fm(file);
      const rec = d?.recommendedEdition?.isbn13 && String(d.recommendedEdition.isbn13);
      if (!rec || d.cover?.source !== 'openlibrary' || !d.cover.isbn13 || String(d.cover.isbn13) === rec) continue;
      const out = `${OUT}/${slug}.jpg`;
      const buf = await fetchCover([{ kind: 'isbn', value: rec }], true);
      if (buf) {
        await sharp(buf).rotate().resize({ width: 600, withoutEnlargement: true }).jpeg({ quality: 82, mozjpeg: true }).toFile(out);
        await record(slug, out, 'openlibrary');
        adopt(file, rec);
        console.log(`  ok    ${slug} now shows ${rec}`); fixed++;
      } else {
        if (existsSync(out)) unlinkSync(out);
        delete meta[slug];
        adopt(file, null);
        console.log(`  none  ${slug}: no image for ${rec}, back to a generated cover`); fellBack++;
      }
    }
    writeFileSync(META, JSON.stringify(meta, null, 0) + '\n');
    console.log(`\n${fixed} covers now match the recommended edition, ${fellBack} fell back to generated`);
    return;
  }

  if (fromIsbn) {
    const cands: { slug: string; isbn: string; work: string; edTitle: string }[] = [];
    for (const f of files) {
      const slug = f.replace(/\.md$/, '');
      if (only.size && !only.has(slug)) continue;
      const d = fm(`src/content/works/${f}`);
      const isbn = d?.recommendedEdition?.isbn13;
      if (!d || d.cover?.source !== 'generated' || !isbn) continue;
      if (existsSync(`${OUT}/${slug}.jpg`) && !force) continue;
      cands.push({ slug, isbn: String(isbn), work: d.title ?? slug, edTitle: d.recommendedEdition?.title ?? '' });
    }
    const { winners, ceded } = resolveSharing(cands);
    console.log(`${cands.length} works on a generated cover now have an ISBN`);
    console.log(`  ${winners.length} will be tried, ${ceded} cede a shared anthology cover and stay generated\n`);
    let got = 0, missed = 0;
    for (const c of winners) {
      const buf = await fetchCover([{ kind: 'isbn', value: c.isbn }]);
      if (!buf) { missed++; continue; }
      const out = `${OUT}/${c.slug}.jpg`;
      await sharp(buf).rotate().resize({ width: 600, withoutEnlargement: true }).jpeg({ quality: 82, mozjpeg: true }).toFile(out);
      await record(c.slug, out, 'openlibrary');
      adopt(`src/content/works/${c.slug}.md`, c.isbn);
      console.log(`  ok    ${c.slug}`); got++;
    }
    writeFileSync(META, JSON.stringify(meta, null, 0) + '\n');
    console.log(`\nadopted ${got} real covers, ${missed} had no image on Open Library`);
    return;
  }
  let done = 0, miss = 0, skip = 0;
  for (const f of files) {
    const slug = f.replace(/\.md$/, '');
    if (only.size && !only.has(slug)) continue;
    const d = fm(`src/content/works/${f}`);
    if (!d) continue;
    const out = `${OUT}/${slug}.jpg`;
    if (existsSync(out) && !force) {
      if (!meta[slug]) await record(slug, out, 'existing');
      skip++; continue;
    }
    if (d.cover?.source !== 'openlibrary') { skip++; continue; }
    const keys: { kind: 'id' | 'olid' | 'isbn'; value: string }[] = [];
    if (d.cover.coverId) keys.push({ kind: 'id', value: String(d.cover.coverId) });
    if (d.cover.olid) keys.push({ kind: 'olid', value: d.cover.olid });
    for (const isbn of [d.cover.isbn13, d.recommendedEdition?.isbn13, ...(d.otherEditions ?? []).map((e: any) => e.isbn13)]) if (isbn && !keys.some((k) => k.value === isbn)) keys.push({ kind: 'isbn', value: isbn });
    if (!keys.length) { skip++; continue; }
    const buf = await fetchCover(keys);
    if (!buf) { console.log(`  miss  ${slug}`); miss++; continue; }
    await sharp(buf).rotate().resize({ width: 600, withoutEnlargement: true }).jpeg({ quality: 82, mozjpeg: true }).toFile(out);
    await record(slug, out, 'openlibrary');
    console.log(`  ok    ${slug}`); done++;
  }
  writeFileSync(META, JSON.stringify(meta, null, 0) + '\n');
  console.log(`covers: ${done} fetched, ${miss} missed, ${skip} skipped`);
}
async function record(slug: string, file: string, source: string) {
  const img = sharp(file);
  const { width = 400, height = 600 } = await img.metadata();
  const strip = await img.clone().extract({ left: 0, top: 0, width: Math.max(1, Math.round(width * 0.12)), height }).resize(1, 1).raw().toBuffer();
  const hex = '#' + [...strip.slice(0, 3)].map((c) => c.toString(16).padStart(2, '0')).join('');
  meta[slug] = { w: width, h: height, spine: hex, spineInk: luminance(hex) > 0.45 ? '#2a2422' : '#f2e8e4', source };
}
main();
