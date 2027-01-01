/**
 * The questions a reader asks about a book, an author or a reading list, answered from
 * facts the page already holds.
 *
 * Search engines and answer engines lift a short, direct answer under a question far
 * more readily than they dig the same fact out of a facts table or a sidebar. Google
 * stopped showing FAQ rich results in 2026, so the markup is not for a snippet: it is
 * for the AI answers that read a page's question and answer pairs, and the published
 * tests credit the visible questions more than the markup. Both are here, and they say
 * the same thing word for word, because markup that differs from the page is spam.
 *
 * Nothing is written for this: every answer is built from front matter that the guide
 * already shows and that the validator already checks, so an answer cannot drift from
 * the page or claim a fact no one has verified. A question with no data behind it is
 * left out rather than answered vaguely.
 */
import type { Work, Author, Program, loadCatalog } from './catalog';
import { difficultyLabel, lengthHint, lengthLabel, yearLabel } from './catalog';
import { describeEdition, isTranslated } from './editions';
import { SOURCE_NAME, type FreeRead } from './free';
import { abs } from './url';

export interface Faq {
  q: string;
  a: string;
  /** A link shown after the answer, for the reader who wants the whole shelf. Not in the markup. */
  more?: { href: string; label: string };
}

export const faqLd = (items: Faq[], pageUrl: string) => ({
  '@context': 'https://schema.org', '@type': 'FAQPage', '@id': `${abs(pageUrl)}#questions`,
  mainEntity: items.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
});

/** "A, B and C". */
export const andList = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const stop = (s: string) => (/[.!?]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);
/** "8 of the 9 reading lists we track", or "All 9" when it is every one. */
const ofLists = (n: number, total: number) => (n === total ? `All ${total} reading lists we track` : `${n === 1 ? 'One' : n} of the ${total} reading lists we track`);
const an = (w: string) => (/^[aeiou]/i.test(w) ? 'an' : 'a');

/** Catalogue authors that are not a person: no "who wrote it" answer, no author questions. */
const NOT_A_PERSON = new Set(['anonymous', 'various', 'bible']);

type Assigned = Awaited<ReturnType<typeof loadCatalog>>['assigned'];
type Assignment = NonNullable<ReturnType<Assigned['get']>>[number];

/** "St. John's College (Freshman year)", one entry per program, every segment named. */
function whereAssigned(mine: Assignment[]) {
  const byProgram = new Map<string, { program: Program; segs: string[] }>();
  for (const x of mine) {
    const e = byProgram.get(x.program.id) ?? { program: x.program, segs: [] };
    const unit = x.program.data.segmentLabel.toLowerCase();
    const seg = unit === 'year' && !/year/i.test(x.segment.label) ? `${x.segment.label} year` : x.segment.label;
    // A list with one segment ("The list") has nothing to say about where in it.
    if (x.program.data.segments.length > 1 && !e.segs.includes(seg)) e.segs.push(seg);
    byProgram.set(x.program.id, e);
  }
  return [...byProgram.values()]
    .sort((a, b) => (a.program.data.order ?? 0) - (b.program.data.order ?? 0))
    .map(({ program, segs }) => (segs.length ? `${program.data.name} (${andList(segs)})` : program.data.name));
}

export function workFaq(o: {
  work: Work; author: Author; mine: Assignment[]; programTotal: number;
  /** The difficulty shelf's one-line description, from taxonomies/difficulties.yaml. */
  difficultyNote?: string;
  free?: Pick<FreeRead, 'url' | 'edition'> & { where: string; translator?: string };
  url: (p: string) => string;
}): Faq[] {
  const { work, author, mine } = o;
  const d = work.data;
  const t = d.title;
  const out: Faq[] = [];
  const translated = isTranslated(work);
  const noun = translated ? 'translation' : 'edition';

  const pick = describeEdition(work, author.data.name, d.recommendedEdition);
  if (pick.named && d.recommendedEdition) {
    const ed = d.recommendedEdition;
    const who = pick.translator ? `the translation by ${pick.translator}` : pick.editor ? `the edition edited by ${pick.editor}` : `the ${ed.publisher} edition`;
    const pub = [pick.translator || pick.editor ? ed.publisher : undefined, ed.year].filter(Boolean).join(', ');
    const others = d.otherEditions
      .map((e) => ({ e, info: describeEdition(work, author.data.name, e) }))
      .filter((x) => x.info.named)
      .map((x) => `${x.info.short}${x.e.why ? ` (${x.e.why.replace(/\.$/, '').replace(/^./, (c) => c.toLowerCase())})` : ''}`);
    out.push({
      q: `Which ${noun} of ${t} should I read?`,
      a: [
        `We recommend ${who}${pub ? ` (${pub})` : ''}.`,
        ed.why ? stop(ed.why) : '',
        others.length ? `Also good: ${andList(others)}.` : '',
      ].filter(Boolean).join(' '),
      more: { href: '#translation', label: `Compare the ${noun}s` },
    });
  }

  const len = lengthLabel[d.length].toLowerCase();
  out.push({
    q: `How long is ${t}?`,
    a: d.pages
      ? `About ${d.pages} pages, which makes it ${an(len)} ${len} book by this site's measure (${lengthHint[d.length]}).`
      : `${lengthLabel[d.length]}, which on this site means ${lengthHint[d.length]}.`,
    more: { href: o.url(`/books/length/${d.length}/`), label: `Every ${len} book on the lists` },
  });

  const diff = difficultyLabel(d.difficulty).toLowerCase();
  out.push({
    q: `Is ${t} hard to read?`,
    a: `We rate it ${diff}, ${d.difficulty} of 5 for a first-year reader.${o.difficultyNote ? ` ${diff.replace(/^./, (c) => c.toUpperCase())} means: ${o.difficultyNote.replace(/^./, (c) => c.toLowerCase())}` : ''}`,
    more: { href: o.url(`/books/difficulty/${diff}/`), label: `Every ${diff} book on the lists` },
  });

  const where = whereAssigned(mine);
  if (where.length) {
    out.push({
      q: `Which great books programs assign ${t}?`,
      a: `${ofLists(where.length, o.programTotal)}: ${andList(where)}.`,
    });
  }

  if (!NOT_A_PERSON.has(author.id)) out.push({
    q: `Who wrote ${t}, and when?`,
    a: `${author.data.name}, ${/^c\.|BCE|CE|century/i.test(yearLabel(work)) ? '' : 'in '}${yearLabel(work)}${translated ? `. It was written in ${d.language.id.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())}` : ''}.`,
    more: { href: o.url(`/authors/${author.id}/`), label: `About ${author.data.name}` },
  });

  if (o.free) {
    const f = o.free;
    const here = f.where === 'here';
    out.push({
      q: `Can I read ${t} free online?`,
      a: `Yes. ${stop(f.edition)} It is out of copyright and free to read ${here ? 'on this site' : `at ${SOURCE_NAME[f.where] ?? 'a free library'}`}.${pick.named && (f.translator ? f.translator !== pick.translator : true) ? ` It is not the ${noun} the programs assign, so for a class get ${pick.translator ? `the ${pick.translator} translation` : pick.editor ? `the ${pick.editor} edition` : 'the edition we recommend'}.` : ''}`,
      more: { href: f.url, label: here ? 'Read it here' : `Read it at ${SOURCE_NAME[f.where] ?? 'the library'}` },
    });
  }
  return out;
}

export function authorFaq(o: { author: Author; works: Work[]; assigned: Assigned; programTotal: number; url: (p: string) => string }): Faq[] {
  const { author, works } = o;
  const name = author.data.name;
  const out: Faq[] = [];
  if (NOT_A_PERSON.has(author.id)) return out;
  const titles = works.map((w) => w.data.title);
  if (works.length > 1) {
    out.push({
      q: `Which books by ${name} are on the great books lists?`,
      a: stop(`${works.length} of them, in the order written: ${andList(titles)}`),
    });
    const lists = (w: Work) => new Set((o.assigned.get(w.id) ?? []).map((x) => x.program.id)).size;
    const most = [...works].sort((a, b) => lists(b) - lists(a) || a.data.difficulty - b.data.difficulty)[0];
    const easiest = [...works].sort((a, b) => a.data.difficulty - b.data.difficulty || lists(b) - lists(a))[0];
    const n = lists(most);
    const parts = [
      n > 0 ? `${most.data.title} is the one the most programs assign (${n} of ${o.programTotal}).` : '',
      easiest.id !== most.id && easiest.data.difficulty < most.data.difficulty
        ? `${easiest.data.title} is the most approachable, rated ${difficultyLabel(easiest.data.difficulty).toLowerCase()} against ${difficultyLabel(most.data.difficulty).toLowerCase()}.`
        : `None of the others is easier: it is rated ${difficultyLabel(most.data.difficulty).toLowerCase()}.`,
    ].filter(Boolean);
    if (n > 0) out.push({ q: `Which ${name} book should I read first?`, a: parts.join(' ') });
  } else if (works.length === 1) {
    out.push({ q: `Which book by ${name} is on the great books lists?`, a: stop(titles[0]), more: { href: o.url(`/books/${works[0].id}/`), label: `The guide to ${titles[0]}` } });
  }
  const progs = new Map<string, Program>();
  for (const w of works) for (const x of o.assigned.get(w.id) ?? []) progs.set(x.program.id, x.program);
  if (progs.size) {
    const names = [...progs.values()].sort((a, b) => (a.data.order ?? 0) - (b.data.order ?? 0)).map((p) => p.data.name);
    out.push({
      q: `Which great books programs assign ${name}?`,
      a: `${ofLists(progs.size, o.programTotal)}: ${andList(names)}.`,
    });
  }
  return out;
}

export function programFaq(o: {
  program: Program; unique: number; freeCount: number;
  segments: { label: string; sublabel?: string; items: { work?: Work }[] }[];
  first?: Work; firstAuthor?: string; freeHref: string; partial?: boolean; checkedLong?: string;
}): Faq[] {
  const p = o.program.data;
  const unit = p.segmentLabel.toLowerCase();
  const out: Faq[] = [
    {
      q: `How many books are on the ${p.name} reading list?`,
      a: `${o.partial ? `${o.unique} of the works on it have a guide here` : `${o.unique} works`}, in ${o.segments.length} ${unit}${o.segments.length === 1 ? '' : 's'}: ${andList(o.segments.map((s) => `${s.label}${unit === 'year' ? ' year' : ''} (${s.items.length})`))}${o.partial ? '. A few more are named in the source note on the page' : ''}.`,
    },
  ];
  /* "Columbia core reading list 2026" is a question about whether the list is still the one in
     use, so say which year's list this is and when it was last read against the source. */
  if (o.checkedLong) {
    out.push({
      q: `Is this the current ${p.name} reading list?`,
      a: `${p.listFor ? `It follows the list the program published for ${p.listFor.replace(/^in effect since /, 'use since ')}` : 'It follows the list on the program\'s own site'}. We last checked it against the official page on ${o.checkedLong}.`,
    });
  }
  if (o.first) out.push({ q: `What book does the ${p.name} list start with?`, a: `In the program's own order it opens with ${o.first.data.title}${o.firstAuthor ? ` by ${o.firstAuthor}` : ''}.` });
  if (o.freeCount) {
    out.push({
      q: `Can I read the ${p.name} books free?`,
      a: `${o.freeCount} of the ${o.unique}${o.partial ? ' works here' : ''} are out of copyright and can be read free online, on this site or at public domain libraries such as Standard Ebooks and Project Gutenberg.`,
      more: { href: o.freeHref, label: 'The free ones, with links' },
    });
  }
  return out;
}
