/*
 * The gift guide's choice of books, shared by /gifts/ and by the guide pages, which point a
 * reader to it while people are shopping for presents. The notes are the owner's to
 * rewrite; edition lines and links come from each work's front matter.
 */
import { hasGuide, type Work } from '~/lib/catalog';
import { isbn13ToAsin } from '~/lib/affiliates';
import notStocked from '~/assets/bookshop-missing.json';

/**
 * A pick normally wraps the guide's recommended edition. `isbn13` names one of the work's
 * other editions instead, for a book whose best present is not the edition the guide
 * recommends for study (the Odyssey, where the film's audience is looking for Wilson).
 */
export interface Pick { slug: string; note: string; isbn13?: string }
export interface Group { id: string; label: string; intro: string; picks: Pick[] }

export const GROUPS: Group[] = [
  {
    id: 'starting',
    label: 'For someone who keeps meaning to start',
    intro: 'Short, clear and good company from the first page. None of these needs a course to enjoy.',
    picks: [
      { slug: 'marcus-aurelius-meditations', note: 'A Roman emperor\'s private notebook, written on campaign and never meant for anyone else. Hays makes it sound like a person talking to himself, which is what it is, and it can be opened at any page.' },
      { slug: 'austen-pride-and-prejudice', note: 'The safest present here: funny from the first sentence and short enough to finish over the holidays. Give it to someone who has only seen the adaptations.' },
      { slug: 'sophocles-antigone', note: 'Oedipus the King, Antigone and the play about Oedipus\'s death, in one paperback. Each reads in an evening, and Fagles wrote them to be spoken aloud.' },
      { slug: 'epic-of-gilgamesh', note: 'The oldest story on any reading list: a king loses his friend and walks to the end of the world to escape dying. Under a hundred pages, and stranger than anyone expects.' },
    ],
  },
  {
    id: 'winter',
    label: 'For a long winter',
    intro: 'Big books for someone with time off and a chair by the window.',
    picks: [
      // Note drafted by Claude for the owner to rewrite, December 2026: the Nolan film sends people to this book.
      { slug: 'homer-odyssey', isbn13: '9780393356250', note: 'For someone who saw the Nolan film and wants the whole story: the Cyclops, Circe, the visit to the dead, and a homecoming that fills half the book. Nolan named Emily Wilson\'s translation as the one to read, and it moves as fast as the film.' },
      { slug: 'tolstoy-war-and-peace', note: 'Easier going than its reputation: mostly families, dances and love affairs, with the war arriving in pieces. For the reader with a quiet January ahead.' },
      { slug: 'cervantes-don-quixote', note: 'The first great novel is also one of the funniest. In the second half the characters have read the first, and that joke still feels new four hundred years on.' },
      { slug: 'george-eliot-middlemarch', note: 'A whole English town, its marriages, debts and ambitions, told by a narrator who is fair to every one of them. Best for someone with patience and a long holiday.' },
      { slug: 'montaigne-essays', note: 'A thousand pages to dip into rather than read through: essays on cannibals, thumbs, friendship and sleep. The right book for someone who reads a few pages before bed.' },
    ],
  },
  {
    id: 'poetry',
    label: 'For a poetry reader',
    intro: 'Translations by poets, in editions that look as good on a shelf as they read.',
    picks: [
      { slug: 'beowulf', note: 'A monster, his mother and a dragon, put into English by a Nobel laureate. The Old English faces each page, which turns a short poem into a handsome object.' },
      { slug: 'sappho-poems', note: 'Most of what survives of Sappho is fragments, and Carson prints the gaps as brackets and white space. A small, beautiful book for anyone who keeps poetry by the bed.' },
      { slug: 'dante-divine-comedy', note: 'Hell, Purgatory and Paradise in one cloth Everyman volume with a ribbon marker. Of everything on this page it is the one that most looks like a present.' },
      { slug: 'lucretius-on-the-nature-of-things', note: 'A Roman poem arguing that the world is made of atoms and that death is nothing to fear. Stallings puts it in rhyming couplets that move quickly.' },
    ],
  },
  {
    id: 'history',
    label: 'For the history reader and the arguer',
    intro: 'For someone who reads about wars and politics and has never gone back to the sources.',
    picks: [
      { slug: 'thucydides-peloponnesian-war', note: 'Athens against Sparta, told by an Athenian general who lost his command in it. The Landmark edition puts a map beside nearly every page, so the campaigns are easy to follow.' },
      { slug: 'herodotus-histories', note: 'The first historian, a traveller who believed half of what he was told and wrote down all of it. A big, heavy, well made book for someone who likes maps.' },
      { slug: 'plato-republic', note: 'For the friend who argues about politics at dinner. Plato asks what justice is and whether it pays, and Bloom\'s close translation lets a reader check the argument step by step.' },
      { slug: 'homer-iliad', note: 'Where most of the reading lists begin: the anger of Achilles and the last weeks of Troy. Lattimore keeps Homer\'s long lines and repetitions, so it reads as grave as it is.' },
    ],
  },
  {
    id: 'short',
    label: 'Short enough to finish by New Year',
    intro: 'Each is under 120 pages and fits a stocking.',
    picks: [
      { slug: 'kafka-metamorphosis', note: 'A man wakes up as an insect, and his family\'s first worry is his job. Sixty pages, read in an afternoon, and hard to forget.' },
      { slug: 'woolf-a-room-of-ones-own', note: 'Woolf on money, rooms and why there was no woman Shakespeare. Witty enough to read aloud, and the easiest way into her.' },
      { slug: 'mann-death-in-venice', note: 'A famous writer on holiday comes apart in a city with cholera in it. Heim\'s translation catches how dryly Mann tells it.' },
    ],
  },
];

/** Every work the guide names, before the build drops any that lose a stocked ISBN. */
export const GIFT_SLUGS = new Set(GROUPS.flatMap((g) => g.picks.map((p) => p.slug)));

/**
 * Gift season runs from mid November to the end of December. It is decided at build time,
 * and the site deploys often enough that the links drop off in early January.
 */
export function giftSeason(today = new Date()): boolean {
  return (today.getMonth() === 10 && today.getDate() >= 15) || today.getMonth() === 11;
}

const missing = new Set(notStocked as string[]);

/** The edition a pick wraps: the one its `isbn13` names, else the guide's recommendation. */
export function giftEdition(w: Work | undefined, isbn13?: string) {
  if (!isbn13) return w?.data.recommendedEdition;
  return (w?.data.otherEditions ?? []).find((e) => e.isbn13 === isbn13);
}

/**
 * Whether a work makes the gift page: both buttons must land on the recommended edition
 * itself, or the book is left off rather than sending a gift buyer to a search.
 */
export function giftReady(w: Work | undefined, isbn13?: string): boolean {
  const isbn = giftEdition(w, isbn13)?.isbn13;
  return Boolean(w && hasGuide(w) && isbn && isbn13ToAsin(isbn) && !missing.has(isbn));
}

/** The section of the gift page that holds a guide's own book, if the book is on it. */
export function giftGroupOf(w: Work): Group | undefined {
  if (!GIFT_SLUGS.has(w.id) || !giftReady(w)) return undefined;
  return GROUPS.find((g) => g.picks.some((p) => p.slug === w.id));
}
