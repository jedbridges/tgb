/** Editorial validation beyond the zod schema. Exit 1 on failure. */
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { parse } from 'yaml';
import { readPrograms } from './lib/programs';
import { numberWord } from '../src/lib/words';

let errors = 0, warnings = 0;
const err = (m: string) => { console.error(`✗ ${m}`); errors++; };
const warn = (m: string) => { console.warn(`· ${m}`); warnings++; };

const fm = (file: string) => {
  const src = readFileSync(file, 'utf8');
  const m = src.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) return null;
  return { data: parse(m[1]) as Record<string, any>, body: m[2] };
};
const works = new Map<string, { data: Record<string, any>; body: string }>();
for (const f of readdirSync('src/content/works')) if (f.endsWith('.md')) { const p = fm(`src/content/works/${f}`); if (p) works.set(f.replace(/\.md$/, ''), p); else err(`bad frontmatter: ${f}`); }
const authors = new Set(readdirSync('src/content/authors').filter((f) => f.endsWith('.md')).map((f) => f.replace(/\.md$/, '')));
const programs = readPrograms();

// programs -> works
const referenced = new Set<string>();
for (const p of programs) {
  /* A work may legitimately recur across segments (the Summa spans two Great Books volumes,
     St. John's reads Plutarch in both freshman and sophomore year), so only a repeat inside
     one segment is suspect, and not even then if the source list names it twice under
     different titles (Adler numbers the Old and New Testaments as separate entries). */
  for (const s of p.segments) {
    const seen = new Set<string>();
    for (const it of s.items) {
      referenced.add(it.work);
      const key = `${it.work}|${it.title ?? ''}`;
      if (seen.has(key)) warn(`${p.id}/${s.id}: ${it.work} listed twice`); seen.add(key);
      if (!works.has(it.work)) err(`${p.id}: references missing work ${it.work}`);
    }
  }
}

/* A segment's description names authors, and the list under it changes when the school changes
   its syllabus. Fifteen of them once named someone the school no longer assigned, or never
   had, directly above a list that said otherwise. So any author the site knows who is named
   in a description must be on that segment's own list. */
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const surname = (a: string) => plain(a).split(/\s+/).pop() ?? '';
const surnames = new Set(programs.flatMap((p) => p.segments.flatMap((s) => s.items.map((i) => surname(i.author ?? '')))).filter((n) => /^[A-Z][a-z]{3,}$/.test(n)));
for (const w of ['Bible', 'Philosophers', 'Assembly', 'Peasants', 'Court', 'Congress', 'Anonymous', 'Various']) surnames.delete(w);
for (const p of programs) for (const s of p.segments) {
  const listed = plain(s.items.map((i) => `${i.author ?? ''} ${i.title ?? ''} ${i.note ?? ''}`).join(' '));
  const own = `${p.name} ${p.institution ?? ''}`;
  for (const n of new Set(plain(s.description ?? '').match(/[A-Z][a-z]{3,}/g) ?? [])) {
    if (surnames.has(n) && !listed.includes(n) && !own.includes(n)) err(`${p.id}/${s.id}: description names ${n}, who is not on that list`);
  }
}
for (const slug of works.keys()) if (!referenced.has(slug)) warn(`work ${slug} is in no program`);

// ISBNs
function isValidIsbn13(v: string): boolean {
  if (!/^97[89]\d{10}$/.test(v)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(v[i]) * (i % 2 ? 3 : 1);
  return (10 - (sum % 10)) % 10 === Number(v[12]);
}
/** Every `isbn13` key anywhere in a work's front matter, with a readable path to it. */
function isbnFields(node: unknown, path = ''): [string, string][] {
  if (Array.isArray(node)) return node.flatMap((n, i) => isbnFields(n, `${path}[${i}]`));
  if (!node || typeof node !== 'object') return [];
  return Object.entries(node as Record<string, unknown>).flatMap(([k, v]) => {
    const p = path ? `${path}.${k}` : k;
    return k === 'isbn13' && v != null ? [[p, String(v)] as [string, string]] : isbnFields(v, p);
  });
}
const isbn979: string[] = [];

// works
const BANNED = /\b(timeless|masterpiece|delve|tapestry|in conclusion|testament to|rich tapestry)\b/i;
const REQUIRED_H = ['## Overview', '## How to read it', '## Questions it raises'];
const TITLE_SLUGS = new Set(['broken-spears', 'ecomodernist-manifesto', 'lectures-on-the-harvard-classics']);
for (const [slug, { data, body }] of works) {
  if (!authors.has(data.author)) err(`${slug}: author ${data.author} has no file`);
  /* A dangling `related` slug is a build failure, not a warning: the collection schema types
     it as reference('works') and Astro only resolves that at build time, so an invented slug
     sails through this script and then takes the build down several minutes later. */
  /* A title in translation is searched for under its original and its other English
     renderings; a work that carries one and no aliases is findable only one way. */
  if (data.originalTitle && !(data.aliases ?? []).length) warn(`${slug}: originalTitle set but no aliases`);
  for (const r of data.related ?? []) {
    const id = typeof r === 'string' ? r : r.id;
    if (!works.has(id)) err(`${slug}: related "${id}" has no file`);
    if (id === slug) err(`${slug}: related lists itself`);
  }
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  const wc = (t?: string) => (t ? t.trim().split(/\s+/).filter(Boolean).length : 0);
  const st = data.status ?? 'stub';
  if (st !== 'stub') {
    if (words < 550) err(`${slug}: status ${st} but body is ${words} words`);
    for (const h of REQUIRED_H) if (!body.includes(h)) err(`${slug}: missing "${h}"`);
    if (!/## (What happens|The argument)/.test(body)) err(`${slug}: missing "## What happens" or "## The argument"`);
    if (!data.whyItMatters) err(`${slug}: ${st} requires whyItMatters`);
    if (wc(data.synopsis) < 80 || wc(data.synopsis) > 140) warn(`${slug}: synopsis is ${wc(data.synopsis)} words (want 90-120)`);
    if (data.whyItMatters && (wc(data.whyItMatters) < 90 || wc(data.whyItMatters) > 180)) warn(`${slug}: whyItMatters is ${wc(data.whyItMatters)} words (want 100-160)`);
    if ((data.highlights ?? []).length < 2) err(`${slug}: ${st} requires at least 2 highlights`);
    if ((data.keyThemes ?? []).length < 2) err(`${slug}: ${st} requires at least 2 keyThemes`);
  }
  if (st === 'published' || st === 'reviewed') {
    if (!data.recommendedEdition?.isbn13) err(`${slug}: ${st} requires recommendedEdition.isbn13`);
  }
  // The jacket a reader sees must be the edition the guide tells them to buy. Hand-placed
  // scans (manual, archive) are exempt: they are chosen by eye and may be a better image.
  /* The schema only checks the shape. A mistyped digit still matches it, and the buy
     buttons then point at another book or a dead page, so every ISBN-13 the front matter
     carries must also pass its check digit. 979 ISBNs are valid but have no ISBN-10, so
     their Amazon button falls back to search; they are counted, not refused. */
  for (const [field, value] of isbnFields(data)) {
    if (!isValidIsbn13(value)) err(`${slug}: ${field} ${value} is not a valid ISBN-13 (check digit or form)`);
    else if (value.startsWith('979')) isbn979.push(`${slug}: ${field}`);
  }
  const recIsbn = data.recommendedEdition?.isbn13, coverIsbn = data.cover?.isbn13;
  if (recIsbn && coverIsbn && String(recIsbn) !== String(coverIsbn) && !['manual', 'archive'].includes(data.cover?.source))
    err(`${slug}: cover.isbn13 ${coverIsbn} differs from recommendedEdition.isbn13 ${recIsbn}`);
  const text = `${data.synopsis ?? ''} ${data.whyItMatters ?? ''} ${body}`;
  const b = text.match(BANNED); if (b) warn(`${slug}: banned phrase "${b[0]}"`);
  if (/—/.test(text)) err(`${slug}: contains an em dash`);
  // YAML flow style truncates any value at its first comma, silently losing text.
  // Reject flow mappings in the rich fields, and catch notes that were already clipped.
  const fmBlock = readFileSync(`src/content/works/${slug}.md`, 'utf8').split(/^---$/m)[1] ?? '';
  for (const field of ['keyThemes', 'highlights', 'otherEditions']) {
    const re = new RegExp(`^${field}:[\\s\\S]*?^\\s*-\\s*\\{`, 'm');
    if (re.test(fmBlock)) err(`${slug}: ${field} uses YAML flow style ({ ... }); commas truncate values, use block style`);
  }
  const clipped = (t: string | undefined) => t && t.length > 12 && !/[.!?…"')\]]$/.test(t.trim());
  for (const k of data.keyThemes ?? []) if (clipped(k.note)) err(`${slug}: keyTheme note looks truncated: "${k.note}"`);
  for (const h of data.highlights ?? []) if (clipped(h.note)) err(`${slug}: highlight note looks truncated: "${h.note}"`);

  for (const h of data.highlights ?? []) {
    const modern = !['english', 'middle-english'].includes(data.language) && !h.translator && !/paraphrase/i.test(h.note ?? '');
    if (modern) warn(`${slug}: highlight without translator or paraphrase note`);
  }
  /* Slugs are author-title, except for works known by their title alone: scripture, founding
     documents, and a few edited volumes whose compiler nobody would search for. Renaming those
     would break live URLs and every program and related reference, so they are exempt here. */
  const titleSlug = slug.startsWith('bible-') || data.genre === 'founding-document' || TITLE_SLUGS.has(slug);
  if (slug.split('-')[0] !== data.author.split('-')[0] && !['bible', 'anonymous', 'various'].includes(data.author) && !titleSlug) warn(`${slug}: author ${data.author} does not match slug prefix`);
}
// 12-gram duplication across works (templated sameness)
const grams = new Map<string, string>();
for (const [slug, { body }] of works) {
  const w = body.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
  const local = new Set<string>();
  for (let i = 0; i + 12 <= w.length; i++) { const g = w.slice(i, i + 12).join(' '); if (local.has(g)) continue; local.add(g); const o = grams.get(g); if (o && o !== slug) { err(`${slug} shares a 12-word run with ${o}: "${g}"`); break; } grams.set(g, slug); }
}
/* A shelf note that says "on eight of the nine lists" goes stale the day a list is added, and
   the guides once read "12 of the 9". The total is checked here; the other number needs a
   count when this fails. */
for (const f of readdirSync('src/content/shelf-notes')) {
  for (const [said, total] of readFileSync(`src/content/shelf-notes/${f}`, 'utf8').matchAll(/\bof the ([a-z]+) lists\b/g))
    if (total !== numberWord(programs.length)) err(`shelf note ${f}: says "${said}", and there are ${programs.length} lists`);
}
/* The weekly email's running order. A dangling slug here would not fail the build, it
   would fail the Thursday job with nobody watching, so it is checked with everything else. */
if (existsSync('content/newsletter.yaml')) {
  const n = parse(readFileSync('content/newsletter.yaml', 'utf8')) as any;
  const curated: { work: string; subject?: string; also?: string[] }[] = n?.curated ?? [];
  const seen = new Set<string>();
  for (const { work: slug, subject, also } of curated) {
    if (subject && subject.length > 95) err(`newsletter: subject for ${slug} is ${subject.length} characters, over 95`);
    if (also && (also.length !== 2 || new Set([slug, ...also]).size !== 3)) err(`newsletter: ${slug} needs two different companions, neither of them itself`);
    for (const o of also ?? []) {
      if (!works.has(o)) err(`newsletter: ${slug} is paired with ${o}, which has no work file`);
      else if (!works.get(o)!.data.recommendedEdition?.isbn13) err(`newsletter: ${slug} is paired with ${o}, which has no recommended ISBN to link`);
    }
    if (!works.has(slug)) err(`newsletter: curated slug ${slug} has no work file`);
    else if (n?.rotation?.requireRecommendedIsbn !== false && !works.get(slug)!.data.recommendedEdition?.isbn13)
      warn(`newsletter: curated ${slug} has no recommended ISBN, so its email carries no direct buy link`);
    if (seen.has(slug)) err(`newsletter: ${slug} appears twice in the running order`);
    seen.add(slug);
  }
  if (!['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].includes(String(n?.send?.day).toLowerCase()))
    err(`newsletter: send.day is not a day of the week: ${n?.send?.day}`);
}

if (isbn979.length) console.log(`${isbn979.length} ISBN-13s start 979 and have no ISBN-10, so their Amazon button is a search: ${isbn979.join('; ')}`);
console.log(`${works.size} works, ${authors.size} authors, ${programs.length} programs · ${errors} errors, ${warnings} warnings`);
if (errors) process.exit(1);
