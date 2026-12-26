/**
 * Build the weekly email and hand it to Buttondown as a scheduled send.
 *
 * The email is assembled, not written (src/lib/issue.ts does it). Every work file already
 * carries the three things the signup form promises (why it matters, how to read it, which
 * translation to get), and that prose has been through validate-content. Generating fresh copy each week
 * would drift from the house voice and bypass every check, in the one channel where a
 * mistake cannot be edited after the fact.
 *
 *   npx tsx scripts/newsletter.ts --dry-run             the next email, printed
 *   npx tsx scripts/newsletter.ts --dry-run --work X    any work, printed
 *   npx tsx scripts/newsletter.ts --dry-run --weeks 3   the next three, printed
 *   npx tsx scripts/newsletter.ts --schedule            create the scheduled draft
 *   npx tsx scripts/newsletter.ts --configure           point Buttondown's redirects here
 *   npx tsx scripts/newsletter.ts --diagnose            what the list looks like from here
 *   npx tsx scripts/newsletter.ts --verify              prove the send path, send nothing
 *   npx tsx scripts/newsletter.ts --check               did Saturday's email go out
 *   npx tsx scripts/newsletter.ts --nudge               resend confirmation to the unconfirmed
 *   npx tsx scripts/newsletter.ts --preview             mail the next email to the owner
 *
 * A dry run makes no network call of any kind. --schedule needs BUTTONDOWN_API_KEY and
 * refuses to act if the work it picked has already gone out.
 */
import { appendFileSync, readFileSync, statSync } from 'node:fs';
import { buildIssue, readSchedule, readWorks, type Edition, type Work } from '../src/lib/issue';

const API = 'https://api.buttondown.com/v1';
const SITE = (process.env.SITE_URL || 'https://greatbookslist.com').replace(/\/$/, '');
const AMAZON_TAG = (process.env.AMAZON_ASSOCIATE_TAG || '').trim();
const BOOKSHOP_ID = (process.env.BOOKSHOP_AFFILIATE_ID || '').trim();
const KEY = (process.env.BUTTONDOWN_API_KEY || '').trim();

const argv = process.argv.slice(2);
const flag = (n: string) => argv.includes(`--${n}`);
const opt = (n: string) => { const i = argv.indexOf(`--${n}`); return i === -1 ? undefined : argv[i + 1]; };
const DRY = flag('dry-run') || !(flag('schedule') || flag('configure') || flag('diagnose')
  || flag('verify') || flag('check') || flag('nudge') || flag('preview'));

/* Every email carries this marker so the next run can see what has already gone out.
   Buttondown is the source of truth for that, not a file in the repo, because a file
   can be reverted or a run can fail after sending and leave the two disagreeing. */
const MARK = (slug: string) => `<!-- gbl:work=${slug} -->`;
const MARK_RE = /<!--\s*gbl:work=([a-z0-9-]+)\s*-->/g;

const works = readWorks();
const schedule = readSchedule();
const entryFor = (slug: string) => schedule.curated.find((e) => e.work === slug);
const missing = new Set(JSON.parse(readFileSync('src/assets/bookshop-missing.json', 'utf8')) as string[]);

/* Amazon's product id for a printed book is the ISBN-10, so a 978 ISBN-13 becomes a
   direct product link rather than a search page listing the translations the email just
   spent a paragraph choosing between. This mirrors isbn13ToAsin in src/lib/affiliates.ts,
   which cannot be imported here: it reads import.meta.env at module load. */
const isbn13ToAsin = (isbn13?: string): string | undefined => {
  if (!isbn13) return undefined;
  const d = isbn13.replace(/[^0-9]/g, '');
  if (d.length !== 13 || !d.startsWith('978')) return undefined;
  const core = d.slice(3, 12);
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(core[i]) * (10 - i);
  const rem = 11 - (sum % 11);
  return core + (rem === 11 ? '0' : rem === 10 ? 'X' : String(rem));
};

const amazonUrl = ({ isbn13, asin: given, title, author }: Edition) => {
  const asin = given ?? isbn13ToAsin(isbn13);
  const base = asin ? `https://www.amazon.com/dp/${asin}`
    : isbn13 ? `https://www.amazon.com/s?k=${isbn13}&i=stripbooks`
    : `https://www.amazon.com/s?k=${encodeURIComponent(`${title} ${author}`)}&i=stripbooks`;
  const u = new URL(base);
  if (AMAZON_TAG) { u.searchParams.set('tag', AMAZON_TAG); u.searchParams.set('linkCode', 'll1'); }
  return u.toString();
};

/* The same rules as bookshopUrl in src/lib/affiliates.ts, for the same reason. */
const bookshopUrl = ({ isbn13, title, author }: Edition) => {
  if (isbn13 && !missing.has(isbn13)) return BOOKSHOP_ID ? `https://bookshop.org/a/${BOOKSHOP_ID}/${isbn13}` : `https://bookshop.org/book/${isbn13}`;
  return `https://bookshop.org/search?${BOOKSHOP_ID ? `affiliate=${BOOKSHOP_ID}&` : ''}keywords=${encodeURIComponent(`${title} ${author}`)}`;
};

/* The instant whose local time in the given zone is the wanted wall clock. Mountain time
   is six or seven hours behind UTC depending on the month, so the offset is read back
   from the candidate rather than assumed. */
const zoned = (y: number, mo: number, d: number, h: number, tz: string) => {
  let t = Date.UTC(y, mo, d, h, 0, 0);
  for (let i = 0; i < 3; i++) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hour12: false,
    }).formatToParts(new Date(t)).reduce<Record<string, number>>((a, p) => (p.type !== 'literal' ? { ...a, [p.type]: Number(p.value) } : a), {});
    const seen = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour % 24, parts.minute);
    const drift = Date.UTC(y, mo, d, h, 0) - seen;
    if (drift === 0) break;
    t += drift;
  }
  return new Date(t);
};

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** The next configured send day strictly after `from`, at the configured local hour. */
const nextSend = (from: Date): Date => {
  const { day, hour, timezone } = schedule.send;
  const want = DAYS.indexOf(String(day).toLowerCase());
  if (want === -1) throw new Error(`send.day is not a day: ${day}`);
  for (let i = 1; i <= 8; i++) {
    const c = new Date(from.getTime() + i * 864e5);
    const local = new Intl.DateTimeFormat('en-US', { timeZone: timezone, weekday: 'long', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(c);
    const g = (t: string) => local.find((p) => p.type === t)!.value;
    if (DAYS.indexOf(g('weekday').toLowerCase()) !== want) continue;
    const at = zoned(Number(g('year')), Number(g('month')) - 1, Number(g('day')), hour, timezone);
    if (at.getTime() > from.getTime()) return at;
  }
  throw new Error('no send day found in the next week');
};

/* ---- choosing the week's book ---- */

const eraOf = (w: Work) => String(w.data.era);
const regionOf = (w: Work) => String(w.data.region);

/**
 * The curated run first, then a rotation over everything left. The rotation holds era and
 * region apart by the configured number of weeks and prefers the works a reader is most
 * likely to finish, so the automatic half does not immediately turn into a wall of the
 * hardest books nobody picked by hand.
 */
const pick = (sent: string[], count: number): Work[] => {
  const out: Work[] = [];
  const taken = new Set(sent);
  const history = [...sent];
  const { era: eraGap, region: regionGap } = schedule.rotation.spacing;
  const needIsbn = schedule.rotation.requireRecommendedIsbn !== false;

  const recent = (n: number) => history.slice(-n).map((s) => works.get(s)).filter(Boolean) as Work[];

  while (out.length < count) {
    const curated = schedule.curated.find((e) => !taken.has(e.work))?.work;
    let chosen: Work | undefined;

    if (curated) {
      chosen = works.get(curated);
      if (!chosen) throw new Error(`curated slug has no work file: ${curated}`);
    } else {
      const clashesEra = new Set(recent(eraGap).map(eraOf));
      const clashesRegion = new Set(recent(regionGap).map(regionOf));
      const eligible = [...works.values()].filter((w) =>
        !taken.has(w.slug) &&
        (!needIsbn || w.data.recommendedEdition?.isbn13) &&
        !clashesEra.has(eraOf(w)) &&
        !clashesRegion.has(regionOf(w)));
      /* Easier and shorter first among equals: the rotation should keep feeling like an
         invitation, not a reading list that gets steadily more punishing. */
      chosen = eligible.sort((a, b) =>
        (a.data.difficulty - b.data.difficulty) ||
        (['short', 'medium', 'long', 'epic'].indexOf(a.data.length) - ['short', 'medium', 'long', 'epic'].indexOf(b.data.length)) ||
        a.slug.localeCompare(b.slug))[0];
    }

    if (!chosen) throw new Error('nothing left to send that satisfies the rotation rules');
    out.push(chosen);
    taken.add(chosen.slug);
    history.push(chosen.slug);
  }
  return out;
};

/* ---- rendering ---- */

/* Named on links back to the site so analytics can say a visit came from the email. It
   names the email and nobody in it. */
const here = (path: string) => `${SITE}${path}?utm_source=newsletter&utm_medium=email`;

const render = (w: Work) => {
  const i = buildIssue(w, entryFor(w.slug), SITE, works);
  const guide = here(`/books/${i.slug}/`);
  const lines: string[] = [MARK(i.slug), '', `## ${i.title}`, `*${i.author}, ${i.year}*`, '', i.why];

  if (i.tip) lines.push('', '### How to read it', '', i.tip);

  if (i.edition) {
    const free = i.free && (i.free.startsWith(SITE) ? here(i.free.slice(SITE.length)) : i.free);
    lines.push('', '### The edition to get', '', `*${i.edition.title}*${i.edition.label ? `, ${i.edition.label}` : ''}.${i.edition.why ? ` ${i.edition.why}` : ''}`);
    lines.push('', [
      `**[Buy on Amazon](${amazonUrl(i.edition)})**`,
      `**[Buy on Bookshop.org](${bookshopUrl(i.edition)})**`,
      free && `[Read it free](${free})`,
    ].filter(Boolean).join(' · '));
  }

  if (i.also.length) {
    lines.push('', '### Two more for the same mood');
    for (const o of i.also) {
      lines.push('', `**[${o.title}](${here(`/books/${o.slug}/`)})**, ${o.author}${o.edition.label ? `, ${o.edition.label}` : ''}. ${o.edition.why ?? ''} [Amazon](${amazonUrl(o.edition)}) · [Bookshop.org](${bookshopUrl(o.edition)})`);
    }
  }

  if (i.passage) {
    lines.push('', '### One passage', '', `> ${i.passage.text}`);
    if (i.passage.credit) lines.push('', `*${i.passage.credit}*`);
  }

  if (i.question) lines.push('', '### A question to sit with', '', i.question);

  /* Amazon's required sentence, word for word but for the pronoun, in the email itself:
     a disclosure on the site does not cover a link that never passes through it. */
  lines.push('', '---', '', `The full guide is at [${i.title}](${guide}).`, '',
    '*As an Amazon Associate we earn from qualifying purchases. Bookshop.org links also support this site. You pay the same either way.*');

  return { subject: i.subject, body: lines.join('\n'), slug: i.slug };
};

/* ---- Buttondown ---- */

const api = async (path: string, init: RequestInit = {}) => {
  if (!KEY) throw new Error('BUTTONDOWN_API_KEY is not set');
  const r = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Token ${KEY}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  });
  if (!r.ok) throw new Error(`Buttondown ${init.method ?? 'GET'} ${path} returned ${r.status}: ${(await r.text()).slice(0, 300)}`);
  if (r.status === 204) return null;
  const text = await r.text();
  return text ? JSON.parse(text) : null;
};

/* An email on its way or already gone. A draft is neither: one left lying around would
   otherwise take its work out of the queue and quietly cost that week an email. */
const GONE = new Set(['scheduled', 'about_to_send', 'in_flight', 'sent', 'partially_sent', 'resending', 'throttled']);

/**
 * Put a file in Buttondown's own store and return where it landed.
 *
 * Multipart, so it cannot go through api(): that helper sets a JSON content type, and a
 * multipart body needs fetch to set the header itself so the boundary matches.
 */
const upload = async (path: string): Promise<string> => {
  if (!KEY) throw new Error('BUTTONDOWN_API_KEY is not set');
  const size = statSync(path).size;
  // Their limit, and worth failing on by name rather than as an opaque 400.
  if (size > 1_000_000) throw new Error(`${path} is ${Math.round(size / 1024)}KB, over Buttondown's 1MB limit`);
  const body = new FormData();
  body.append('image', new Blob([readFileSync(path)], { type: 'image/png' }), path.split('/').pop());
  const r = await fetch(`${API}/images`, { method: 'POST', headers: { Authorization: `Token ${KEY}` }, body });
  const text = await r.text();
  if (!r.ok) throw new Error(`upload of ${path} returned ${r.status}: ${text.slice(0, 200)}`);
  /* The field naming has moved between API versions, so take whichever value is a URL
     rather than guessing at the key. */
  const found = Object.values(JSON.parse(text) as Record<string, unknown>)
    .find((v) => typeof v === 'string' && v.startsWith('http'));
  if (typeof found !== 'string') throw new Error(`upload of ${path} returned no URL: ${text.slice(0, 200)}`);
  return found;
};

/** Every work Buttondown has sent or is about to send, in the order it was published. */
const alreadySent = async (): Promise<string[]> => {
  const seen: { slug: string; at: string }[] = [];
  for (let page = 1; page <= 20; page++) {
    const r = await api(`/emails?page=${page}`);
    for (const e of r.results ?? []) {
      if (!GONE.has(String(e.status))) continue;
      for (const m of String(e.body ?? '').matchAll(MARK_RE)) seen.push({ slug: m[1], at: e.publish_date ?? e.creation_date ?? '' });
    }
    if (!r.next) break;
  }
  return seen.sort((a, b) => a.at.localeCompare(b.at)).map((s) => s.slug);
};

/*
 * Left alone, Buttondown drops a reader on its own hosted newsletter page the moment they
 * submit, which carries none of this site's branding and offers them a second empty
 * subscribe box. A successful signup then reads as a failed one. These two settings send
 * them to pages here instead: one for the unconfirmed state, one for after they confirm.
 */
const configure = async () => {
  const list = await api('/newsletters');
  const n = (list.results ?? [])[0];
  if (!n?.id) throw new Error('the API key reaches no newsletter');
  const want = {
    subscription_redirect_url: `${SITE}/subscribed/`,
    subscription_confirmation_redirect_url: `${SITE}/welcome/`,
    /* Unset, the confirmation and the weekly email arrive from a bare address with no
       name on them, which is most of what a reader has to judge whether the thing they
       just signed up for is the thing that landed. */
    from_name: 'The Great Books',
    /* Not the confirmation email's subject, however much it wants rewording: customising
       a transactional email needs the Standard plan, and the whole PATCH is refused with
       it in. The sender name above does most of the same work on the free plan. */
    description: 'One great book a week: why it matters, how to read it, and which translation to get.',
  };
  await api(`/newsletters/${n.id}`, { method: 'PATCH', body: JSON.stringify(want) });
  console.log(`Configured ${n.username ?? n.id}:`);
  for (const [k, v] of Object.entries(want)) console.log(`  ${k} = ${v}`);

  /* The seal and the share card.
   *
   * Setting these two to a URL on this site looks like it works: the PATCH is accepted and
   * the field comes back populated, pointing at a Buttondown proxy wrapped around the
   * address given. That proxy then serves nothing, and the newsletter's own page shows a
   * broken image where the seal should be. So the files are uploaded instead, and the
   * fields are set to the address the upload hands back.
   *
   * Sent after the settings above and on its own: these are the fields most likely to be
   * refused, and Buttondown refuses a whole PATCH over one bad field. */
  try {
    const art = {
      /* The transparent one: Buttondown's template puts this on a white card, and the
         paper-backed version showed up there as an off-colour tile around the seal. */
      icon: await upload('public/brand/newsletter-avatar-clear-600.png'),
      image: await upload('public/og-default.png'),
    };
    await api(`/newsletters/${n.id}`, { method: 'PATCH', body: JSON.stringify(art) });
    for (const [k, v] of Object.entries(art)) console.log(`  ${k} = ${v}`);
  } catch (e) {
    console.log(`  icon and image not set: ${(e as Error).message}`);
    console.log('  upload them by hand at https://buttondown.com/settings');
  }
};

/*
 * Why a signup did or did not produce a confirmation email. Counts and settings only: the
 * answer never depends on whose address it was, and a CI log is a poor place for one.
 */
const diagnose = async () => {
  const n = ((await api('/newsletters')).results ?? [])[0];
  if (!n?.id) throw new Error('the API key reaches no newsletter');
  console.log(`newsletter: ${n.username} (${n.name ?? 'no display name'})`);
  /* Print the newsletter's own scalar settings. Which ones exist moves between API
     versions, and the one that explains a missing email is rarely the one guessed at. */
  const SECRET = /key|token|secret|password/i;
  for (const [k, v] of Object.entries(n).sort())
    if (!SECRET.test(k) && (v === null || ['string', 'number', 'boolean'].includes(typeof v)))
      console.log(`  ${k} = ${v === null || v === '' ? '(unset)' : v}`);

  const states = new Map<string, number>();
  let total = 0, newest = '';
  for (let page = 1; page <= 20; page++) {
    const r = await api(`/subscribers?page=${page}`);
    for (const sub of r.results ?? []) {
      total++;
      const state = String(sub.type ?? sub.subscriber_type ?? 'unknown');
      states.set(state, (states.get(state) ?? 0) + 1);
      const at = String(sub.creation_date ?? '');
      if (at > newest) newest = at;
    }
    if (!r.next) break;
  }
  console.log(`subscribers: ${total}`);
  for (const [state, count] of [...states].sort()) console.log(`  ${state}: ${count}`);
  console.log(`most recent signup: ${newest || '(none)'}`);

  /* Sending domains, which decide whether mail leaves as greatbookslist.com or on
     Buttondown's shared one. Wrapped because the endpoint may not exist on this plan, and
     a diagnosis should not fail over the part it was only curious about. */
  try {
    const d = await api('/domains');
    const rows = d?.results ?? [];
    console.log(`sending domains: ${rows.length}`);
    for (const row of rows) console.log(`  ${JSON.stringify(row).slice(0, 400)}`);
    if (!rows.length) console.log('  none configured, so mail goes out on Buttondown\'s shared domain');
  } catch (e) {
    console.log(`sending domains: not readable here (${(e as Error).message.slice(0, 120)})`);
  }
  /* An unactivated subscriber is waiting on a confirmation email Buttondown has already
     sent, which is worth saying because it looks identical to a signup that failed.
     Nothing is claimed in the other direction: an empty unactivated count means everyone
     confirmed just as readily as it means confirmation was never asked for, and the first
     version of this said the second out loud on a list that had just used the first. */
  if (states.get('unactivated')) {
    console.log('\nAt least one address is unactivated: a confirmation email was sent and is waiting to be clicked.');
  } else if (total) {
    console.log('\nNobody is waiting to confirm.');
  }
};

/*
 * The one path nothing else exercises: Thursday's POST. It runs unattended, so a payload
 * Buttondown will not take is a week with no email and nobody watching. This sends the
 * real body as a draft, which is never delivered to anyone, checks it came back, and
 * removes it again, so the state of the account afterwards is the state before it.
 */
const verify = async () => {
  const before = await alreadySent();
  const work = pick(before, 1)[0];
  const email = render(work);
  const publish = nextSend(new Date());
  console.log(`verifying with ${work.slug}; everything created here is deleted again`);

  /* Both halves of the real call. A draft proves the payload, but Thursday posts
     status: scheduled with a publish_date, and that is the request that has to be right:
     it runs unattended, and a date Buttondown will not take is a week with no email and
     nobody watching. The scheduled one is made last and removed first. */
  for (const status of ['draft', 'scheduled'] as const) {
    const body: Record<string, unknown> = { subject: email.subject, body: email.body, status };
    if (status === 'scheduled') body.publish_date = publish.toISOString();
    const created = await api('/emails', { method: 'POST', body: JSON.stringify(body) });
    if (!created?.id) throw new Error(`Buttondown accepted the ${status} email but returned no id`);
    try {
      const back = await api(`/emails/${created.id}`);
      const intact = back?.subject === email.subject && String(back?.body ?? '').includes(MARK(work.slug));
      console.log(`  ${status}: created ${created.id}, status came back as ${back?.status}`);
      if (status === 'scheduled') {
        const when = String(back?.publish_date ?? '');
        const matches = when.startsWith(publish.toISOString().slice(0, 16));
        console.log(`    publish_date ${when || '(none)'} ${matches ? 'matches' : 'DOES NOT MATCH'} the ${publish.toISOString()} asked for`);
        if (!matches) throw new Error('Buttondown stored a different send time than the one requested');
        if (back?.status !== 'scheduled') throw new Error(`asked for scheduled, got ${back?.status}`);
      }
      console.log(`    subject and body came back ${intact ? 'intact' : 'CHANGED'}`);
      if (!intact) throw new Error('what came back is not what was sent');
    } finally {
      await api(`/emails/${created.id}`, { method: 'DELETE' });
      console.log(`    ${status} deleted`);
    }
  }

  /* The one that matters after a scheduled email has existed: a leftover would count as
     sent and quietly take this work out of the queue. */
  const still = await alreadySent();
  const next = pick(still, 1)[0];
  console.log(`  queue unaffected: ${still.length} works counted as sent, next is still ${next.slug}`);
  if (still.length !== before.length || next.slug !== work.slug) throw new Error('something survived the cleanup; check Buttondown for a stray email');
  console.log(`\nThursday will post a scheduled email for ${publish.toISOString()} and it will be accepted.`);
};

/*
 * Sunday's question: did yesterday's email leave, and how many hand-picked weeks remain.
 *
 * The Thursday job going green only proves Buttondown accepted a scheduled email. This is
 * the half nobody was watching. It answers through GITHUB_OUTPUT and the workflow opens the
 * issue, so the script needs no GitHub access.
 */
const check = async () => {
  const now = Date.now();
  let went: string | undefined;
  for (let page = 1; page <= 20 && !went; page++) {
    const r = await api(`/emails?page=${page}`);
    went = (r.results ?? []).find((e: any) => {
      const age = now - Date.parse(e.publish_date ?? '');
      return ['sent', 'partially_sent'].includes(String(e.status)) && age > 0 && age < 6 * 864e5 && new RegExp(MARK_RE.source).test(String(e.body ?? ''));
    })?.publish_date;
    if (!r.next) break;
  }
  const sent = new Set(await alreadySent());
  const left = schedule.curated.filter((e) => !sent.has(e.work)).length;
  console.log(went ? `The weekly email went out at ${went}.` : 'No weekly email has gone out in the last six days.');
  console.log(`${left} hand-picked weeks left in content/newsletter.yaml.`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `missed=${went ? 'no' : 'yes'}\nleft=${left}\n`);
};

/*
 * Resend the confirmation to anyone still unconfirmed. Buttondown does this by itself a
 * day after signup; this is for when the first one went astray and waiting is the only
 * other option.
 */
const nudge = async () => {
  let found = 0;
  for (let page = 1; page <= 20; page++) {
    const r = await api(`/subscribers?page=${page}`);
    for (const sub of r.results ?? []) {
      if (String(sub.type ?? '') !== 'unactivated') continue;
      found++;
      await api(`/subscribers/${sub.id}/send-reminder`, { method: 'POST' });
      console.log(`  reminder sent to subscriber ${sub.id}`);
    }
    if (!r.next) break;
  }
  console.log(found ? `${found} reminder(s) sent.` : 'Nobody is waiting to confirm.');
};

/*
 * The next email, in an inbox, today.
 *
 * Everything else proves the machinery: that the payload is accepted, that the schedule
 * lands on the right morning, that the body comes back the way it went. None of it shows
 * what a reader opens, because that is Buttondown's template wrapped around our markdown
 * and neither of us has seen the two together. A draft sent to the account's own address
 * is the only way to look at the real thing before real people get it.
 *
 * It goes to the address on the newsletter rather than one passed in: the owner is who
 * should be reviewing, and an address typed into a workflow input is an address written
 * into a run's public metadata for no reason. The draft is deleted afterwards, so the
 * queue sees nothing and Saturday still sends the same work.
 */
const preview = async (only?: string) => {
  const n = ((await api('/newsletters')).results ?? [])[0];
  const to = n?.email_address;
  if (!to) throw new Error('the newsletter has no account address to send a preview to');
  const work = only ? works.get(only) : pick(await alreadySent(), 1)[0];
  if (!work) throw new Error(`no work with slug ${only}`);
  const email = render(work);
  const created = await api('/emails', {
    method: 'POST',
    body: JSON.stringify({ subject: email.subject, body: email.body, status: 'draft' }),
  });
  if (!created?.id) throw new Error('Buttondown accepted the draft but returned no id');
  try {
    await api(`/emails/${created.id}/send-draft`, { method: 'POST', body: JSON.stringify({ recipients: [to] }) });
    console.log(`Sent "${email.subject}" to the account address.`);
    console.log(`  work: ${work.slug}`);
  } finally {
    await api(`/emails/${created.id}`, { method: 'DELETE' });
    console.log('  draft deleted, so the queue still has this work to send');
  }
};

const main = async () => {
  const only = opt('work');
  const weeks = Number(opt('weeks') ?? 1);

  if (flag('configure')) return configure();
  if (flag('diagnose')) return diagnose();
  if (flag('verify')) return verify();
  if (flag('check')) return check();
  if (flag('nudge')) return nudge();
  if (flag('preview')) return preview(only);

  if (DRY) {
    const chosen = only
      ? [works.get(only) ?? (() => { throw new Error(`no work with slug ${only}`); })()]
      : pick([], weeks);
    const when = nextSend(new Date());
    console.log(`# dry run, nothing sent. Next send: ${when.toISOString()} (${schedule.send.day} ${schedule.send.hour}:00 ${schedule.send.timezone})\n`);
    chosen.forEach((w, i) => {
      const e = render(w);
      console.log(`${'='.repeat(72)}\nWEEK ${i + 1}  subject: ${e.subject}\n${'='.repeat(72)}\n${e.body}\n`);
    });
    return;
  }

  const sent = await alreadySent();
  const work = only ? works.get(only) : pick(sent, 1)[0];
  if (!work) throw new Error(`no work with slug ${only}`);
  if (sent.includes(work.slug)) { console.log(`${work.slug} has already gone out. Nothing to do.`); return; }

  const email = render(work);
  const publish = nextSend(new Date());
  const created = await api('/emails', {
    method: 'POST',
    body: JSON.stringify({ subject: email.subject, body: email.body, status: 'scheduled', publish_date: publish.toISOString() }),
  });
  console.log(`Scheduled ${work.slug} for ${publish.toISOString()}: ${created.id ?? '(no id returned)'}`);
};

main().catch((e) => { console.error(`✗ ${e.message}`); process.exit(1); });
