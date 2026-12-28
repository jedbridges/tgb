/**
 * Amazon buy-link check against the Creators API.
 *
 * Every buy button that points at a product page uses an ASIN, which for a printed book is
 * the ISBN-10 of the ISBN-13 in the guide. A dead ASIN sends a reader who had already
 * decided to buy to an error page. This asks Amazon whether each one resolves, in batches
 * of ten, and writes reports/amazon-check.md (gitignored) with three lists:
 *
 *   not found   the API has no item for the ASIN
 *   not print   the item is a Kindle edition, an audiobook or similar
 *   mismatch    the item's title shares too little with the guide's edition
 *
 * Nothing here edits content. A missing ASIN is removed from a guide only after a second
 * source (the retailer's page or the publisher's) agrees, and no ISBN is recorded from this
 * script alone.
 *
 *   npx tsx scripts/verify-amazon.ts
 *   npx tsx scripts/verify-amazon.ts --only <slug> [...]
 *
 * Credentials are read only from ~/.config/greatbookslist/amazon-creators.csv (the CSV
 * Amazon issues: Credential Id, Secret, Version) and are never printed. The partner tag is
 * the public one already in every buy link; pass it as AMAZON_ASSOCIATE_TAG. Not part of CI.
 *
 * The API allows 1 request per second to begin with and counts a batch of ten as one.
 */
import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { parse } from 'yaml';

/** Mirrors isbn13ToAsin in src/lib/affiliates.ts, which scripts cannot import (it reads import.meta.env). */
function isbn13ToAsin(isbn13?: string): string | undefined {
  if (!isbn13) return undefined;
  const digits = isbn13.replace(/[^0-9]/g, '');
  if (digits.length !== 13 || !digits.startsWith('978')) return undefined;
  const core = digits.slice(3, 12);
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(core[i]) * (10 - i);
  const rem = 11 - (sum % 11);
  return core + (rem === 11 ? '0' : rem === 10 ? 'X' : String(rem));
}

const CSV = `${homedir()}/.config/greatbookslist/amazon-creators.csv`;
const REPORT = 'reports/amazon-check.md';
const ONLY = new Set(process.argv.filter((a, i) => process.argv[i - 1] === '--only'));
const MARKETPLACE = 'www.amazon.com';
const TOKEN_URL: Record<string, string> = {
  '3.1': 'https://api.amazon.com/auth/o2/token',
  '3.2': 'https://api.amazon.co.uk/auth/o2/token',
  '3.3': 'https://api.amazon.co.jp/auth/o2/token',
};
const API = 'https://creatorsapi.amazon/catalog/v1/getItems';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function die(msg: string): never {
  console.error(msg);
  process.exit(1);
}

/** Minimal CSV line split that honours double quotes. */
function csvRow(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (const ch of line) {
    if (ch === '"') q = !q;
    else if (ch === ',' && !q) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

function readCredentials() {
  if (!existsSync(CSV)) die(`Credentials not found at ${CSV}. Save the CSV Amazon issued there, then rerun.`);
  const lines = readFileSync(CSV, 'utf8').split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) die(`${CSV} has no data row.`);
  const head = csvRow(lines[0]).map((h) => h.toLowerCase());
  const row = csvRow(lines[1]);
  const col = (name: string) => row[head.indexOf(name)];
  const id = col('credential id');
  const secret = col('secret');
  const version = col('version');
  if (!id || !secret || !version) die(`${CSV} is missing Credential Id, Secret or Version.`);
  if (!TOKEN_URL[version]) die(`Unknown credential version "${version}"; expected 3.1, 3.2 or 3.3.`);
  return { id, secret, version };
}

async function token(c: ReturnType<typeof readCredentials>): Promise<string> {
  const res = await fetch(TOKEN_URL[c.version], {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ grant_type: 'client_credentials', client_id: c.id, client_secret: c.secret, scope: 'creatorsapi::default' }),
  });
  if (!res.ok) die(`Token request failed: HTTP ${res.status}`);
  const j: any = await res.json();
  if (!j.access_token) die('Token response had no access_token.');
  return j.access_token;
}

interface Entry { slug: string; role: 'recommended' | 'other'; title: string; edTitle?: string; isbn13?: string; asin: string }

function readEntries(): Entry[] {
  const out: Entry[] = [];
  for (const f of readdirSync('src/content/works')) {
    if (!f.endsWith('.md')) continue;
    const slug = f.replace(/\.md$/, '');
    if (ONLY.size && !ONLY.has(slug)) continue;
    const m = readFileSync(`src/content/works/${f}`, 'utf8').match(/^---\n([\s\S]*?)\n---/);
    if (!m) continue;
    const d = parse(m[1]);
    const add = (ed: any, role: Entry['role']) => {
      if (!ed) return;
      const asin = ed.asin ?? isbn13ToAsin(ed.isbn13);
      if (asin) out.push({ slug, role, title: d.title, edTitle: ed.title, isbn13: ed.isbn13, asin });
    };
    add(d.recommendedEdition, 'recommended');
    for (const ed of d.otherEditions ?? []) add(ed, 'other');
  }
  return out;
}

const words = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter((w) => w.length > 2);

/** Share of the guide's title words found in Amazon's title. Loose on purpose: catalogue titles carry subtitles. */
function titleOverlap(guide: string, amazon: string): number {
  const g = words(guide);
  if (!g.length) return 1;
  const a = new Set(words(amazon));
  return g.filter((w) => a.has(w)).length / g.length;
}

const NOT_PRINT = /kindle|ebook|e-book|audible|audio|mp3|digital|app/i;

async function main() {
  const tag = process.env.AMAZON_ASSOCIATE_TAG?.trim();
  if (!tag) die('Set AMAZON_ASSOCIATE_TAG (the public partner tag in every buy link) and rerun.');
  const creds = readCredentials();
  const entries = readEntries();
  const asins = [...new Set(entries.map((e) => e.asin))];
  console.log(`${entries.length} buy links, ${asins.length} distinct ASINs`);

  let bearer = await token(creds);
  let tokenAt = Date.now();
  const found = new Map<string, { title: string; binding: string; group: string }>();
  const missing = new Set<string>();

  for (let i = 0; i < asins.length; i += 10) {
    const batch = asins.slice(i, i + 10);
    if (Date.now() - tokenAt > 50 * 60 * 1000) { bearer = await token(creds); tokenAt = Date.now(); }
    let res: Response | undefined;
    for (let attempt = 0; attempt < 5; attempt++) {
      res = await fetch(API, {
        method: 'POST',
        headers: { Authorization: `Bearer ${bearer}`, 'Content-Type': 'application/json', 'x-marketplace': MARKETPLACE },
        body: JSON.stringify({
          itemIds: batch,
          itemIdType: 'ASIN',
          partnerTag: tag,
          marketplace: MARKETPLACE,
          resources: ['itemInfo.title', 'itemInfo.classifications'],
        }),
      });
      if (res.status !== 429 && res.status < 500) break;
      await sleep(2000 * 2 ** attempt);
    }
    if (!res!.ok) {
      const body: any = await res!.json().catch(() => ({}));
      if (body?.reason === 'AssociateNotEligible') die('API answered AssociateNotEligible (HTTP 403). Stop: the account is not yet eligible.');
      die(`GetItems failed: HTTP ${res!.status} ${body?.type ?? ''} ${body?.reason ?? ''} ${body?.message ?? ''}`.trim());
    }
    const j: any = await res!.json();
    const items: any[] = j.itemsResult?.items ?? j.itemResults?.items ?? [];
    for (const it of items) {
      found.set(it.asin, {
        title: it.itemInfo?.title?.displayValue ?? '',
        binding: it.itemInfo?.classifications?.binding?.displayValue ?? '',
        group: it.itemInfo?.classifications?.productGroup?.displayValue ?? '',
      });
    }
    for (const a of batch) if (!found.has(a)) missing.add(a);
    process.stdout.write(`\r${Math.min(i + 10, asins.length)}/${asins.length}`);
    await sleep(1100);
  }
  console.log('');

  const notFound = entries.filter((e) => missing.has(e.asin));
  const notPrint = entries.filter((e) => {
    const f = found.get(e.asin);
    return f && (NOT_PRINT.test(f.binding) || /digital|kindle|audible/i.test(f.group));
  });
  const mismatch = entries.filter((e) => {
    const f = found.get(e.asin);
    if (!f || !f.title) return false;
    return Math.max(titleOverlap(e.edTitle ?? e.title, f.title), titleOverlap(e.title, f.title)) < 0.5;
  });

  const row = (e: Entry, extra = '') =>
    `- ${e.slug} (${e.role}) ISBN ${e.isbn13 ?? 'none'}, ASIN ${e.asin}${extra} https://www.amazon.com/dp/${e.asin}`;
  const md = [
    '# Amazon buy-link check',
    '',
    `Checked ${entries.length} links, ${asins.length} distinct ASINs. Not found: ${notFound.length}. Not print: ${notPrint.length}. Title mismatch: ${mismatch.length}.`,
    '',
    '## Not found',
    ...notFound.map((e) => row(e)),
    '',
    '## Not a print edition',
    ...notPrint.map((e) => row(e, ` [${found.get(e.asin)!.binding || found.get(e.asin)!.group}]`)),
    '',
    '## Title mismatch',
    ...mismatch.map((e) => row(e, ` guide "${e.edTitle ?? e.title}" vs Amazon "${found.get(e.asin)!.title}"`)),
    '',
  ].join('\n');
  mkdirSync('reports', { recursive: true });
  writeFileSync(REPORT, md);
  console.log(`Checked ${entries.length} links (${asins.length} ASINs). Not found ${notFound.length}, not print ${notPrint.length}, mismatch ${mismatch.length}. Wrote ${REPORT}`);
}

main().catch((e) => die(`verify-amazon failed: ${e?.message ?? e}`));
