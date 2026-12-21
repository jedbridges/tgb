import { abs, workUrl, authorUrl } from './url';
import type { Work, Author } from './catalog';
import { lastModified, workFile, authorFile } from './lastmod';

export const breadcrumbs = (items: { name: string; path: string }[]) => ({
  '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: abs(it.path) })),
});

/**
 * inLanguage wants an IETF language tag, not a word. It was emitting "greek", which is not
 * a tag and means nothing to a parser; grc is Ancient Greek and is what these texts are.
 */
const LANG: Record<string, string> = {
  greek: 'grc', latin: 'la', hebrew: 'hbo', aramaic: 'arc', arabic: 'ar', persian: 'fa',
  sanskrit: 'sa', chinese: 'zh', japanese: 'ja', english: 'en', french: 'fr', german: 'de',
  italian: 'it', spanish: 'es', portuguese: 'pt', russian: 'ru', dutch: 'nl', danish: 'da',
  norwegian: 'no', swedish: 'sv', 'old-english': 'ang', 'old-norse': 'non', 'middle-english': 'enm',
  'church-slavonic': 'cu', czech: 'cs', polish: 'pl', turkish: 'tr',
};

export const organizationLd = () => ({
  '@type': 'Organization', '@id': abs('/') + '#org', name: 'The Great Books', url: abs('/'),
  logo: { '@type': 'ImageObject', url: abs('/apple-touch-icon.png').replace(/\/$/, '') },
});

export const bookLd = (work: Work, author: Author, image?: string, free?: { url: string; edition: string; translator?: string }) => {
  const d = work.data;
  const ed = d.recommendedEdition;
  return {
    '@context': 'https://schema.org', '@type': 'Book',
    '@id': abs(workUrl(work.id)),
    name: d.title,
    /* The guide's own date, from git. A page that says when it was last worked on is one an
       answer engine can rank for freshness; one that does not is guessed at. */
    dateModified: lastModified(workFile(work.id)),
    publisher: organizationLd(),
    alternateName: d.originalTitle,
    author: { '@type': 'Person', '@id': abs(authorUrl(author.id)), name: author.data.name, url: abs(authorUrl(author.id)) },
    inLanguage: LANG[d.language.id] ?? d.language.id,
    datePublished: d.year > 0 ? String(d.year) : undefined,
    // A work written in 750 BCE has no ISO publication date, but the period is a real fact
    // and temporalCoverage is the field that can carry it.
    temporalCoverage: d.yearDisplay ?? undefined,
    isbn: ed?.isbn13,
    numberOfPages: d.pages,
    image,
    description: d.synopsis,
    genre: d.genre.id,
    about: d.themes.map((t) => ({ '@type': 'Thing', name: t.id.replace(/-/g, ' ') })),
    keywords: [...d.themes.map((t) => t.id), ...d.keywords].join(', '),
    /*
     * The editions, each as its own thing. The work is Homer's Iliad; the book you can buy is
     * Lattimore's, from Chicago, with its own ISBN. Collapsing the two loses the fact a
     * reader and an answer engine both want, which is precisely which edition to get.
     */
    workExample: (() => {
      const eds = [ed, ...d.otherEditions].filter((e): e is NonNullable<typeof ed> => Boolean(e?.isbn13));
      if (!eds.length) return undefined;
      const items = eds.map((e, i) => ({
        '@type': 'Book', '@id': `${abs(workUrl(work.id))}#edition${i === 0 && e === ed ? '' : `-${e.isbn13}`}`,
        bookFormat: 'https://schema.org/Paperback',
        name: e.title ?? d.title,
        isbn: e.isbn13,
        translator: e.translator ? { '@type': 'Person', name: e.translator } : undefined,
        publisher: e.publisher ? { '@type': 'Organization', name: e.publisher } : undefined,
        datePublished: e.year ? String(e.year) : undefined,
        inLanguage: 'en',
      }));
      /*
       * A free edition is a workExample too, and the one an answer engine should be able
       * to name when someone asks where to read the book for nothing. isAccessibleForFree
       * is the field that says so; without it a free text looks like another thing to buy.
       */
      const all = free
        ? [...items, {
            '@type': 'Book', '@id': `${abs(workUrl(work.id))}#free`,
            bookFormat: 'https://schema.org/EBook',
            name: d.title,
            url: free.url,
            isAccessibleForFree: true,
            translator: free.translator ? { '@type': 'Person', name: free.translator } : undefined,
            inLanguage: 'en',
          }]
        : items;
      return all.length === 1 ? all[0] : all;
    })(),
  };
};

/**
 * The first sentence of an author's own bio, as plain text, clipped at a word if it runs
 * long. Nothing is rewritten: it is the opening of what the owner wrote.
 */
export const bioLead = (body: string | undefined, max = 300): string | undefined => {
  const text = (body ?? '').split(/\n\s*\n/)[0]
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim();
  if (!text) return undefined;
  // A full stop after an initial ("W. E. B. Du Bois") or a title ("St.") does not end the
  // sentence, so those candidates are skipped.
  const notAnEnd = /(?:^|\s)(?:[A-Z]|St|Mr|Mrs|Dr|Jr|Sr|Mt|ca|c|vol|trans|ed)\.$/;
  let first = text;
  for (const m of text.matchAll(/[.!?](?=\s+[A-Z"'(\u00C0-\u024F])/g)) {
    const head = text.slice(0, m.index + 1);
    if (!notAnEnd.test(head)) { first = head; break; }
  }
  if (first.length <= max) return first;
  // Too long: stop at the last comma, colon or semicolon before the limit, else at a word.
  const window = first.slice(0, max);
  const clause = window.search(/[,;:][^,;:]*$/);
  const cut = clause > max / 2 ? window.slice(0, clause) : window.replace(/\s+\S*$/, '');
  return `${cut}...`;
};

export const personLd = (author: Author) => ({
  '@context': 'https://schema.org', '@type': 'Person',
  '@id': abs(authorUrl(author.id)),
  url: abs(authorUrl(author.id)),
  mainEntityOfPage: abs(authorUrl(author.id)),
  description: bioLead(author.body),
  name: author.data.name,
  alternateName: author.data.aliases,
  dateModified: lastModified(authorFile(author.id)),
  birthDate: author.data.born !== undefined && author.data.born > 0 ? String(author.data.born) : undefined,
  deathDate: author.data.died !== undefined && author.data.died > 0 ? String(author.data.died) : undefined,
});

/**
 * The guide's marked passages as Quotation objects, one per highlight, each anchored to
 * its place on the page. A search for the line itself then has a page that says, in the
 * schema's own terms, that this is a quotation from this book by this author.
 */
export const quotationsLd = (work: Work, author: Author) =>
  work.data.highlights.map((h, i) => ({
    '@context': 'https://schema.org', '@type': 'Quotation',
    '@id': `${abs(workUrl(work.id))}#passage-${i + 1}`,
    text: h.text,
    isPartOf: { '@type': 'Book', '@id': abs(workUrl(work.id)), name: work.data.title },
    creator: { '@type': 'Person', name: author.data.name },
    ...(h.location ? { citation: h.location } : {}),
    ...(h.translator ? { translator: { '@type': 'Person', name: h.translator } } : {}),
  }));

export const websiteLd = () => ({
  '@context': 'https://schema.org', '@type': 'WebSite', name: 'The Great Books', url: abs('/'),
  publisher: organizationLd(),
  potentialAction: { '@type': 'SearchAction', target: { '@type': 'EntryPoint', urlTemplate: abs('/books/') + '?q={search_term_string}' }, 'query-input': 'required name=search_term_string' },
});

/** The author's guided works, in the order the page lists them, each pointing at its guide. */
export const authorWorksLd = (name: string, works: Work[]) => ({
  '@context': 'https://schema.org', '@type': 'ItemList', name: `Works by ${name}`, numberOfItems: works.length,
  itemListElement: works.map((w, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(workUrl(w.id)), name: w.data.title })),
});
