import notStocked from '~/assets/bookshop-missing.json';
import { pageTag, type PageKind } from './amazon-tags';

/** Single place for affiliate configuration. IDs come from env; blank IDs degrade to plain retailer links. */
const AMAZON_TAG = (import.meta.env.AMAZON_ASSOCIATE_TAG as string | undefined)?.trim() || '';
const BOOKSHOP_ID = (import.meta.env.BOOKSHOP_AFFILIATE_ID as string | undefined)?.trim() || '';

export const affiliatesEnabled = { amazon: !!AMAZON_TAG, bookshop: !!BOOKSHOP_ID };

export interface BuyTarget {
  title: string;
  author: string;
  isbn13?: string;
  asin?: string;
  /** Whoever tells the edition apart (translator, editor or publisher surname). Only used to narrow a title search. */
  edition?: string;
}

/**
 * For a printed book Amazon's product id (ASIN) is the ISBN-10, so a 978-prefixed
 * ISBN-13 converts into a direct product-page link. That matters here: a search page
 * lists competing translations, which is precisely what a recommended edition is meant
 * to settle. 979-prefixed ISBNs have no ISBN-10 form and fall back to search.
 */
export function isbn13ToAsin(isbn13?: string): string | undefined {
  if (!isbn13) return undefined;
  const digits = isbn13.replace(/[^0-9]/g, '');
  if (digits.length !== 13 || !digits.startsWith('978')) return undefined;
  const core = digits.slice(3, 12);
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(core[i]) * (10 - i);
  const rem = 11 - (sum % 11);
  const check = rem === 11 ? '0' : rem === 10 ? 'X' : String(rem);
  return core + check;
}

export function amazonUrl(w: BuyTarget, page: PageKind = 'other'): string {
  const asin = w.asin ?? isbn13ToAsin(w.isbn13);
  const base = asin
    ? `https://www.amazon.com/dp/${asin}`
    : w.isbn13
      ? `https://www.amazon.com/s?k=${w.isbn13}&i=stripbooks`
      : `https://www.amazon.com/s?k=${encodeURIComponent([w.title, w.author, w.edition].filter(Boolean).join(' '))}&i=stripbooks`;
  const u = new URL(base);
  if (AMAZON_TAG) { u.searchParams.set('tag', pageTag(AMAZON_TAG, page)); u.searchParams.set('linkCode', 'll1'); }
  return u.toString();
}

/** A plain Amazon books search, for things with no single product page, like a secondhand set. */
export function amazonSearchUrl(query: string, page: PageKind = 'other'): string {
  const u = new URL('https://www.amazon.com/s');
  u.searchParams.set('k', query);
  u.searchParams.set('i', 'stripbooks');
  if (AMAZON_TAG) { u.searchParams.set('tag', pageTag(AMAZON_TAG, page)); u.searchParams.set('linkCode', 'll1'); }
  return u.toString();
}

/**
 * Bookshop does not carry everything, and a deep link to an ISBN it has never heard of is
 * a 404 with our affiliate id on it.
 *
 * Every recommended ISBN on the site was checked against bookshop.org in December 2026, and
 * the ones corrected after the January 2027 Amazon check were looked up there too. Most
 * misses are Hackett, whose list Bookshop no longer carries; the rest are editions it has
 * dropped. Ebook and out-of-print ISBNs were replaced with the print edition of the same
 * translation. The misses are listed rather than the hits because the list is shorter, and
 * because a new ISBN should be assumed to work until it is shown not to.
 *
 * Re-check it when the recommended editions change, and every few months: from a
 * bookshop.org page, fetch /book/{isbn} for each ISBN. A miss returns 404, sometimes after
 * redirecting to a /p/books/ address, so check the status, not only the final URL.
 */
const BOOKSHOP_MISSING = new Set(notStocked as string[]);

export function bookshopUrl(w: BuyTarget): string {
  const affiliate = BOOKSHOP_ID ? `affiliate=${BOOKSHOP_ID}&` : '';
  const carried = w.isbn13 && !BOOKSHOP_MISSING.has(w.isbn13);
  if (carried) return BOOKSHOP_ID ? `https://bookshop.org/a/${BOOKSHOP_ID}/${w.isbn13}` : `https://bookshop.org/book/${w.isbn13}`;
  // No ISBN, or one they do not carry: their search, which lands on the work in whatever
  // edition they do have rather than on a dead end. The affiliate id rides along.
  const q = encodeURIComponent(`${w.title} ${w.author}`);
  return `https://bookshop.org/search?${affiliate}keywords=${q}`;
}
