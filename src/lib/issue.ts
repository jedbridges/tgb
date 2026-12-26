/**
 * One issue of the weekly email, as data: a book, how to start it, the edition to get, two
 * more for the same mood, a passage and a question.
 *
 * It is assembled, not written. Every sentence comes from a guide that has been through
 * validate-content; this only decides how much of it fits in an email. The Thursday job
 * (scripts/newsletter.ts) turns the result into Markdown and the /newsletter/ page turns the
 * same result into HTML, so the sample a reader sees before subscribing is the real thing.
 *
 * It reads the files directly rather than through astro:content because the job runs under
 * tsx, where there is no content layer.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { parse } from 'yaml';

/** One line of the running order in content/newsletter.yaml. */
export interface QueueEntry {
  work: string;
  subject?: string;
  /** The two other books. Chosen by shared themes when left out. */
  also?: string[];
  /** How many sentences of "why it matters" to run, where the word limit stops in a bad place. */
  why?: number;
  /** Which paragraph of "How to read it", which quoted highlight and which question, counted from 1. */
  tip?: number;
  passage?: number;
  question?: number;
}

export interface Schedule {
  send: { day: string; hour: number; timezone: string };
  curated: QueueEntry[];
  rotation: { spacing: { era: number; region: number }; requireRecommendedIsbn?: boolean };
}

export interface Work { slug: string; data: Record<string, any>; body: string }

/** What a buy link needs. `label` is the edition as a reader would ask for it. */
export interface Edition { title: string; label: string; author: string; why?: string; isbn13?: string; asin?: string }

export interface Issue {
  slug: string;
  subject: string;
  title: string;
  author: string;
  year: string;
  why: string;
  tip?: string;
  edition?: Edition;
  free?: string;
  also: { slug: string; title: string; author: string; edition: Edition }[];
  passage?: { text: string; credit: string };
  question?: string;
}

const front = (file: string) => {
  const m = readFileSync(file, 'utf8').match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) throw new Error(`no front matter in ${file}`);
  return { data: parse(m[1]) as Record<string, any>, body: m[2].trim() };
};

export const readSchedule = (): Schedule => parse(readFileSync('content/newsletter.yaml', 'utf8')) as Schedule;

export const readWork = (slug: string): Work => ({ slug, ...front(`src/content/works/${slug}.md`) });

export const readWorks = (): Map<string, Work> => new Map(
  readdirSync('src/content/works').filter((f) => f.endsWith('.md'))
    .map((f) => f.replace(/\.md$/, '')).map((slug) => [slug, readWork(slug)]),
);

const authorName = (w: Work): string => {
  const file = `src/content/authors/${w.data.author}.md`;
  return existsSync(file) ? String(front(file).data.name) : String(w.data.author);
};

const flat = (s: string) => s.replace(/\s*\n\s*/g, ' ').trim();
const paragraphs = (s: string) => s.trim().split(/\n{2,}/).map(flat).filter(Boolean);
/* A full stop after a single capital is an initial ("G. M. A. Grube"), not an ending. */
const sentences = (s: string) => s.split(/(?<=[.?!]["'\u2019\u201d]?)(?<!\b[A-Z]\.)(?<!\b(?:St|Dr|Mr|Mrs|c)\.)\s+(?=\S)/);
const wordCount = (s: string) => s.split(/\s+/).length;

/**
 * Whole sentences up to a word limit: an email is never cut mid-thought. A long sentence is
 * let past the limit when what came before it is too short to stand as a paragraph.
 */
const opening = (s: string[], limit: number) => {
  const out: string[] = [];
  for (const x of s) {
    if (wordCount(out.join(' ')) >= limit * 0.4 && wordCount([...out, x].join(' ')) > limit) break;
    out.push(x);
  }
  return out.join(' ');
};

/* A guide's body is a flat run of "## " sections, so slicing on the headings is both
   simpler and safer than a lookahead: the last section has no heading after it. */
const section = (body: string, heading: string): string => {
  const hit = body.split(/^## /m).slice(1).find((p) => p.split('\n')[0].trim().toLowerCase() === heading.toLowerCase());
  return hit ? hit.split('\n').slice(1).join('\n').trim() : '';
};

const editionOf = (w: Work): Edition | undefined => {
  const e = w.data.recommendedEdition;
  if (!e) return undefined;
  const title = String(e.title ?? w.data.title);
  const by = e.translator ? `translated by ${e.translator}` : e.editor ? `edited by ${e.editor}` : '';
  return {
    title, author: authorName(w), why: e.why && flat(String(e.why)), isbn13: e.isbn13, asin: e.asin,
    label: [by, e.publisher].filter(Boolean).join(', '),
  };
};

/** Where to read it free: our own copy first, then the library free-sources.yaml names. */
const freeUrl = (slug: string, site: string): string | undefined => {
  if (existsSync(`src/content/texts/${slug}`)) return `${site}/books/${slug}/text/`;
  const rows = parse(readFileSync('src/content/free-sources.yaml', 'utf8')) as { work: string; url: string }[];
  return rows.find((r) => r.work === slug)?.url;
};

/** Two companions for a book nobody paired by hand: most themes shared, easiest first, one per author. */
const companions = (w: Work, works: Map<string, Work>): string[] => {
  const themes = new Set<string>(w.data.themes ?? []);
  const shared = (o: Work) => (o.data.themes ?? []).filter((t: string) => themes.has(t)).length;
  const ranked = [...works.values()]
    .filter((o) => o.slug !== w.slug && o.data.author !== w.data.author && o.data.recommendedEdition?.isbn13
      && o.data.recommendedEdition.isbn13 !== w.data.recommendedEdition?.isbn13)
    .sort((a, b) => shared(b) - shared(a) || a.data.difficulty - b.data.difficulty || a.slug.localeCompare(b.slug));
  const out: Work[] = [];
  for (const o of ranked) {
    if (out.some((x) => x.data.author === o.data.author)) continue;
    out.push(o);
    if (out.length === 2) break;
  }
  return out.map((o) => o.slug);
};

/**
 * The queue's subject, else one set on the work, else the guide's opening claim where it is
 * short enough to survive an inbox. A claim that runs long falls back to the plain title:
 * a subject line cut mid-clause looks like a broken send.
 */
const subjectFor = (w: Work, entry: QueueEntry | undefined, first: string[]): string => {
  if (entry?.subject) return entry.subject;
  if (w.data.emailSubject) return String(w.data.emailSubject);
  const title = String(w.data.title);
  for (const c of first.slice(0, 2).flatMap((x) => [x.replace(/\.$/, ''), x.split(/[:;]/)[0].trim()])) {
    const full = c.toLowerCase().includes(title.toLowerCase()) ? c : `${title}: ${c}`;
    if (c && full.length <= 95) return full;
  }
  return `${title}, by ${authorName(w)}`;
};

export const buildIssue = (w: Work, entry: QueueEntry | undefined, site: string, works?: Map<string, Work>): Issue => {
  const claims = paragraphs(String(w.data.whyItMatters ?? w.data.synopsis)).flatMap(sentences);
  const subject = subjectFor(w, entry, claims);
  /* Buttondown prints the subject as the email's headline, so an opening sentence that is
     the subject word for word would be read twice in a row. */
  const bare = subject.replace(`${w.data.title}: `, '');
  const why = claims.length > 1 && claims[0].replace(/\.$/, '') === bare ? claims.slice(1) : claims;

  const tips = paragraphs(section(w.body, 'How to read it'));
  const tip = tips[(entry?.tip ?? 1) - 1] ?? tips[0];
  /* Some highlights describe a passage instead of quoting it, and their note says so. On
     the guide the note is right there; under "One passage" in an email it would pass for
     the author's own words, so only real quotations are eligible. */
  const quotes = (w.data.highlights ?? []).filter((h: any) => !/paraphrase/i.test(String(h.note ?? '')));
  const quote = quotes[(entry?.passage ?? 1) - 1] ?? quotes[0];
  const questions = section(w.body, 'Questions it raises').split('\n')
    .filter((l) => /^\s*[-*]\s+/.test(l)).map((l) => l.replace(/^\s*[-*]\s+/, '').trim());

  const also = (entry?.also ?? companions(w, works ?? readWorks())).map(readWork).flatMap((o) => {
    const edition = editionOf(o);
    if (!edition) return [];
    return [{ slug: o.slug, title: String(o.data.title), author: authorName(o), edition }];
  });

  return {
    slug: w.slug,
    subject,
    title: String(w.data.title),
    author: authorName(w),
    year: String(w.data.yearDisplay ?? w.data.year),
    why: entry?.why ? why.slice(0, entry.why).join(' ') : opening(why, 100),
    tip: tip && opening(sentences(tip), 60),
    edition: editionOf(w),
    free: freeUrl(w.slug, site),
    also,
    passage: quote?.text && {
      text: flat(String(quote.text)),
      credit: [quote.location, quote.translator && !/^editor/i.test(quote.translator) && `tr. ${quote.translator}`].filter(Boolean).join(', '),
    },
    question: questions[(entry?.question ?? 1) - 1] ?? questions[0],
  };
};
