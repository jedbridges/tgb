/*
 * The book in brown paper on the home page: one line from a book, and the book wrapped
 * until the reader asks. Bookshops do this with a pencilled line on the parcel. Here the
 * line is a passage the guide already marks, so nothing on the page is written for it.
 *
 * Each pick is a work and the place of the line in its `highlights`. They are chosen by
 * hand for four things: the line stands up with no context, it does not name its own book,
 * it is the author's words rather than a summary, and the jacket is worth finding. The first one is in the HTML;
 * the rest arrive in /wrapped.json when a reader gets near the parcel.
 */
import { getImage } from 'astro:assets';
import { authorOf, coverFor, hasGuide, loadCatalog, yearLabel } from '~/lib/catalog';
import { legibleSpine } from '~/lib/contrast';
import { workUrl } from '~/lib/url';

const PICKS: [slug: string, highlight: number][] = [
  ['austen-emma', 2],
  ['shakespeare-as-you-like-it', 1],
  ['augustine-confessions', 1],
  ['pascal-pensees', 4],
  ['dante-divine-comedy', 2],
  ['shakespeare-twelfth-night', 3],
  ['boswell-life-of-johnson', 1],
  ['homer-odyssey', 1],
  ['mary-shelley-frankenstein', 1],
  ['cervantes-don-quixote', 4],
  ['bacon-advancement-of-learning', 1],
  ['sappho-poems', 3],
  ['marcus-aurelius-meditations', 4],
  ['milton-paradise-lost', 3],
  ['virgil-aeneid', 2],
  ['faraday-chemical-history-of-a-candle', 1],
  ['woolf-a-room-of-ones-own', 4],
  ['beowulf', 2],
  ['sophocles-antigone', 1],
  ['shakespeare-tempest', 2],
];

export interface WrappedBook {
  slug: string; line: string; where: string; title: string; author: string; year: string;
  href: string; cover: string; ratio: number; spine: string;
}

let cached: Promise<WrappedBook[]> | undefined;

/** The picks that still hold: a guide, a real jacket to find under the paper, and the line. */
export function wrappedBooks(): Promise<WrappedBook[]> {
  return (cached ??= (async () => {
    const { works } = await loadCatalog();
    const out: WrappedBook[] = [];
    for (const [slug, i] of PICKS) {
      const work = works.find((w) => w.id === slug);
      const passage = work?.data.highlights[i];
      const { image, meta } = coverFor(slug);
      if (!work || !hasGuide(work) || !passage || !image) continue;
      out.push({
        slug, line: passage.text,
        where: [passage.location, passage.translator && `trans. ${passage.translator}`].filter(Boolean).join(' · '),
        title: work.data.title, author: (await authorOf(work)).data.name, year: yearLabel(work),
        href: workUrl(slug),
        cover: (await getImage({ src: image, width: 440, format: 'webp' })).src,
        ratio: Number(Math.min(1.62, image.height / image.width).toFixed(3)),
        spine: legibleSpine(meta?.spine ?? '#4b4644').bg,
      });
    }
    return out;
  })());
}
