# Growth plan

The living plan for turning the site into affiliate revenue, worked one change a week. Read
this before any growth work and update it at the end of every pass: move what shipped into
the log, and re-rank the backlog against what the numbers said.

This repository is public. The plan and its reasoning live here; the figures do not.
Traffic, clicks and earnings stay in `reports/` (gitignored) and in what is sent to the
owner directly. Never put a number from those sources in this file, a commit or a PR.

## How the site earns

Revenue is a chain, and a change is only worth making if it strengthens a weak link:

1. **Found**: a guide appears in search for a query someone actually types.
2. **Chosen**: the result is clicked over its neighbours (title and description).
3. **Convinced**: the guide answers the question it was found for, and the edition
   recommendation is credible.
4. **Handed off**: the reader clicks a buy link, and it lands on the exact recommended
   edition, not a search page.
5. **Bought**: the retailer closes the sale (out of our hands, except that a product page
   converts far better than a search).

The site is new to search, so link 1 is the constraint for now and most work aims there.
Link 4 is the exception worth doing early: it raises the value of every visit already
arriving, at no cost to anything else.

## What the work may not do

These come from `PRODUCT.md` and bind every pass:

- **Prose stays human-written, except short intros.** No guide text, biography, shelf note or
  edition reason is generated. Agents may write interface words, and an intro of up to three
  sentences for a new page, from cited sources (the owner's decision, 2027-01-01). Growth work
  may restructure, template, link and measure existing prose, and may prepare research for the
  owner to write from.
- **No invented evidence.** No testimonials, ratings, counts of readers, or endorsements.
- **Count readers, do not follow them.** No new trackers, pixels or vendor scripts.
- **The free texts stay free and whole.**
- **A wrong buy link is worse than a search link.** An ISBN is recorded only when the
  edition is confirmed on title, publisher, translator and year; anything less waits for
  the owner.
- Every change goes through a feature branch, the full checks, and a PR that merges itself
  once CI passes (`.github/workflows/automerge.yml`); the owner never has to approve one.

## Measurement

| Source | What it says | How |
| --- | --- | --- |
| Cloudflare Web Analytics | Real readers, visits, referrers, landing pages | `npm run report` |
| Google Search Console | Queries, impressions, clicks, position, per page | `npm run growth` |
| GA4 `affiliate_click` | Buy clicks by page, placement and retailer | `npm run growth` |
| GA4, every event | Which features readers use, and where visits start | `npm run growth` |
| Amazon Associates, Bookshop | Orders and earnings | Finance, monthly |

`npm run growth` needs a read-only Google service account (below). Each run appends to
`reports/growth.csv` and writes the full detail to `reports/growth-YYYY-MM-DD.json`.

### Measurement setup

A one-time job for the owner, since it happens inside the owner's Google accounts. Steps 1 to 3 were done on 2026-12-21
([#73](https://github.com/jedbridges/tgb/issues/73)); the key lives only on the owner's Mac, so
`npm run growth` runs there and not in a cloud session. Step 4 is not yet confirmed.

1. In Google Cloud, create a project, enable the Google Search Console API, the Google
   Analytics Data API and the Google Analytics Admin API, and create a service account
   with a JSON key. Save the key as
   `~/.config/greatbookslist/google-service-account.json`, outside the repository.
2. In Search Console, add the service account's email under Settings, Users and
   permissions, as **Restricted**.
3. In GA4, add the same email under Admin, Property access management, as **Viewer**.
4. In GA4, under Admin, Custom definitions, register `placement` and `retailer` as
   event-scoped custom dimensions, so buy clicks can be split by where the button sits.

## The agent loop

The agents below work this plan, and the owner acts as chairman. GitHub issues are the queue
between them, so every decision is visible there. They are part of a wider team, which also
covers design, engineering, product, curriculum and finance: `docs/team.md` has every role,
its schedule and the rules they all share.

| Role | When | Job |
| --- | --- | --- |
| PM | Mondays | Measures, re-ranks the backlog, keeps at most three `growth` issues labelled `ready`, each with a definition of done and the metric to watch, and writes the chairman's brief |
| Builder | Daily | Takes the top `ready` issue, builds it on a `growth/` branch from a fresh `origin/master`, runs the three checks, opens a PR that closes the issue, labels it `needs-review` |
| Reviewer | Daily, after the builder | Reviews each `needs-review` PR against the rules above and the checks; removes `needs-review` (the auto-merge workflow then merges and deploys it) and confirms the live page, or labels it `needs-changes` with what to fix. Merges green Dependabot PRs itself, and merges a `chairman` PR only when the owner has said so |
| Chairman (the owner) | Weekly | Reads the brief, settles issues labelled `chairman`, does what only the owner can: accounts, keys and outreach |

The rules that keep it safe:

- **One growth change in flight.** The builder does nothing while a PR from a `growth/` branch is
  open. The other roles work on their own branches and do not hold it up.
- **Anything the rules do not settle waits.** An agent unsure whether something is allowed
  labels the issue `chairman` and moves on; nobody acts on it until the owner answers.
- **Nothing leaves the site.** No outreach, posting, emails, new accounts or spending. The
  agents prepare drafts; the owner decides.
- **Stop switch.** A `pause` label on any open issue stops every agent at its next run.
- **Figures stay private.** Issues, PRs and this file are public. Numbers go only in
  `reports/` and in the brief sent to the owner.
- **The checks carry the weight.** Agents reviewing agents share blind spots, so CI, the
  smoke checks and `scripts/verify-editions.ts` are the gate; the reviewer is a second look.

Each week the PM also appends to `reports/growth-log.md` (private) with the figures and how
the last change looks. Finance reads the previous month's Amazon and Bookshop figures on the
2nd (`docs/team.md`).

## Backlog

Ranked by expected revenue per hour of work, re-ranked every pass.

Search Console and GA4 are connected as of 2026-12-21, so items 4 to 6 are no longer
blocked on setup, only on a session that can run `npm run growth`. The `ready` issues as of
2026-12-28, in the order to take them:

- [#144](https://github.com/jedbridges/tgb/issues/144): search Amazon for the
  recommended edition, not just the title, when a guide has no ISBN, and give program rows
  without a product page a search link. First because it is small and touches every guide
  and program row that has no product link.
- [#138](https://github.com/jedbridges/tgb/issues/138): more program pages, the strongest
  page type in search. Saint Mary's shipped on 2026-12-27, and Boston College,
  Mercer, Boston University and Biola on 2027-01-01. The rest are skipped, for reasons
  given on the issue, which is done.
- [#74](https://github.com/jedbridges/tgb/issues/74): check every Amazon buy link against
  the Creators API (item 2). Last because Amazon may still answer that the account is not
  eligible.

1. **Confirm ISBNs for the editions guides already name** (link 4). Works whose
   recommended edition has no ISBN send their buy button to a search page.
   `scripts/find-editions.ts` refuses anything below a near-certain match, which leaves a
   long tail of near misses, many of them anthologies (a Bible book recommended in a
   complete Bible, a short essay in a collected volume). Confirm candidates one at a time
   against Open Library on title, publisher, translator and year; record only confirmed
   ones; list the rest for the owner. Order by traffic once Search Console is connected.
   First pass done (see the log): automatic confirmation against Open Library is nearly
   exhausted, since most remaining works have no catalogue record that matches on every
   field. What is left is a list of near misses, mostly a year apart, for the owner to
   settle by eye. The finder is now strict enough to run with `--apply` (see the log).
   Open Library often leaves the translator out of print records, so many near misses
   are right and simply unconfirmable there; the retailer's own product page names the
   translator and is the better second source for a human check.
2. **Check that every Amazon product link resolves** (link 4). Of the nine recommended
   ISBNs Open Library called ebooks, seven opened Amazon's "Page Not Found" and one (the
   Qur'an) was a print edition mislabelled. So Open Library's format field cannot be
   trusted either way, and other dead buy buttons may sit among the ISBNs it confirms.
   Visiting hundreds of product pages one by one is not the way; Amazon's
   Creators API (which replaced the Product Advertising API) answers which ASINs exist in
   one request per ten. The owner saved the credentials on the Mac on 2026-12-15; the
   script is [#74](https://github.com/jedbridges/tgb/issues/74).
3. **Review suspect existing ISBNs** (link 4). Done for the eleven the verifier flagged
   (see the log), and No Exit now links the Vintage International trade paperback in
   place of a library rebind. `validate:content` now refuses any ISBN-13 whose check
   digit fails. Run the verifier again whenever editions change, since a wrong ISBN can
   arrive with any content edit. Covers are drawn from `cover.isbn13`, so a corrected
   ISBN can leave the old edition's cover in place (Pere Goriot, The Red and the Black,
   and the eight ebook replacements).
4. **Striking-distance queries** (links 1 and 2). Queries where a guide ranks 5 to 20 are
   the cheapest traffic to win. For each, check the title, the H1, the description and the
   internal links pointing at the page against the query's wording. Needs Search Console.
5. **Shown but not clicked** (link 2). Pages with impressions and almost no clicks: the
   title or description is not answering the query. Templated from existing prose and
   edition data, never newly written. Needs Search Console.
6. **Internal links into pages search already likes** (link 1). Raise the pages with
   impressions from the home page, programme pages and related shelves.
7. **Buy button placement and wording** (link 4). Once clicks split by placement, compare
   the hero button with the edition picks and test changes one at a time. Needs the GA4
   custom dimensions and enough clicks to tell a difference.
8. **Links from other sites** (link 1). The site has none yet, and for a new domain that
   is the largest single factor. Prepare a short list of genuinely relevant places (great
   books communities, programme reading pages, library guides) and what each would find
   useful here. The owner decides and does any outreach; nothing is posted or sent from
   here.
9. **Bing Webmaster Tools** (link 1). IndexNow already tells Bing about changes; verifying
   the site there (an owner task) shows whether pages are actually indexed.
10. **Newsletter signups** (return visits). Once traffic exists, measure signups per guide
   view and test placement. `npm run growth` lists them by page, with the size of the list
   where the Buttondown key is present. The email itself is assembled from the guides by
   `src/lib/issue.ts`, runs from the queue in `content/newsletter.yaml`, and is checked every
   Sunday by the Newsletter workflow, which opens an issue if a send was missed or the queue
   falls under eight weeks. The builder refills it: entries choose and pair existing books and
   trim a subject line from the guide, and write no new prose.

## Log

Newest first. One line per shipped change: date, PR, the link it targets, the metric to
watch. Outcomes with figures go in `reports/growth-log.md`, not here.

- 2027-01-01: `npm run growth` reports which features readers use and where visits start, with
  the two countries that send mostly bots left out. It is what the product role works from, and
  what decides whether a feature on trial stays (`docs/team.md`). Link: all of them. Watch:
  nothing moves on its own; it feeds the other changes.
- 2027-01-01: Amazon links carry a tracking ID for the kind of page they are on: guides, reading
  lists, the gift guide, everything else (`src/lib/amazon-tags.ts`). Amazon hides which titles
  sold, but counts orders per ID. Link: Handed off (4). Watch: ordered items by tracking ID in
  the Associates report. Sales before this date, and the weekly email, are under the store ID.
- 2027-01-01: every school list checked against the school's own page. Notre Dame gained Kafka
  and its published order, Chicago's spring Shakespeare became Macbeth, and fifteen year and
  course descriptions stopped naming authors those lists do not assign (the validator now
  refuses that). Program pages show which year a list is for and when it was last checked,
  in the facts, the questions and the search description. The rules for the recurring check
  are in `docs/curriculum-watch.md`. Link: found and chosen. Watch: impressions and click
  through on `/programs/*`, and searches that carry a year.
- 2027-01-01: the Columbia Core page opens with "Start with these books": the list's first
  six works in program order, in their recommended editions, with both buy links. A program
  opts in with `starters` in its front matter. Columbia is first because readers reach the
  page and do not go on to a retailer. Link: Handed off (4). Watch: `affiliate_click` with
  placement `starters`, before any other program gets one.
- 2027-01-01: Biola Torrey Honors College page (issue 138, the last of the set), built from
  the college's Reading List dated 9 July 2025. Link: search and AI-assistant landings.
  Watch: the program rows of `npm run growth` and GA4 landings on `/programs/*`.
- 2027-01-01: Boston University Core Curriculum page (issue 138), built from the Core's own
  reading list for spring and fall 2026. The Core refreshes that list each semester, so
  recheck it in the autumn. Link: search and AI-assistant landings. Watch: the program rows
  of `npm run growth` and GA4 landings on `/programs/*`.
- 2027-01-01: Mercer Great Books Program page (issue 138), built from the program's published
  Core book list. Mercer expects to change that list for 2026-27 and 2027-28, so recheck it
  in the autumn. Link: search and AI-assistant landings. Watch: the program rows of
  `npm run growth` and GA4 landings on `/programs/*`.
- 2027-01-01: Boston College Perspectives on Western Culture page (issue 138), built from the
  course's published Common and Recommended Texts. Biola, Shimer, Hillsdale, Dallas and Fadiman
  were checked and skipped, with the reason for each on the issue. Link: search and
  AI-assistant landings. Watch: the program rows of `npm run growth` and GA4 landings on
  `/programs/*`.
- 2027-01-01: 43 buy links the Creators API check (issue 74) found dead or wrong now carry
  the print ISBN of the same edition, each confirmed in a second record (Open Library, the
  publisher or a shop) and looked up on Bookshop. Most had been ebook ISBNs, which have no
  Amazon product page; three pointed at another book altogether. The two other rows it
  flagged are the right book under a shorter title. Link: Handed off (4). Watch:
  `affiliate_click` on the corrected guides. Rerun `npm run verify:amazon` whenever
  recommended editions change.
- 2026-12-29: Amazon searches for guides with no ISBN now include the translator, editor or
  publisher name, and program rows that name an edition but have no product page get a
  "Search Amazon" link (placement `program-search`) (issue 144; handed off). Watch:
  `hero` and `buybar` clicks on guides with no ISBN, and `program-search` clicks.
- 2026-12-28: `npm run verify:amazon` (issue 74) asks the Creators API whether every buy
  ASIN resolves, is a print edition and carries the guide's title, and writes
  `reports/amazon-check.md`. It edits nothing; a missing ASIN is dropped only after a second
  source agrees. Link: Handed off (4). Watch: `affiliate_click` on the guides whose links
  are corrected from its report.
- 2026-12-26: Saint Mary's Integral Program page (issue 138, first of the program pages),
  built from the program's published 2022-23 seminar list, with a `partial` flag so a list
  with works missing from the site is not titled "All N Books". Link: search and
  AI-assistant landings. Watch: the program rows of `npm run growth` and GA4 landings on
  `/programs/*`.
- 2026-12-26: the weekly email carries three books instead of one, each with Amazon and
  Bookshop links and a disclosure in the email, from a queue hand-picked through March. The
  signup form on book guides moved from below "Read next" to the end of the guide text, and
  /newsletter/ shows a whole issue. Link: return visits. Watch: `newsletter_signup` by page,
  and sessions with source `newsletter`.
- 2026-12-22: the build now fails on an indexable page with no meta description, one under
  70 or over 160 characters, or a title or description shared with another indexable page.
  Author, program and text-section descriptions are fitted to the limit from existing data,
  and repeated section headings are told apart by position. Link: chosen (2). Watch:
  click-through rate on author, program and text pages, four weeks after against four before.
- 2026-12-21: author pages carry a Person with a description (the opening sentence of the
  existing bio), url and mainEntityOfPage, plus an ItemList of their guided works pointing at
  each guide, and each Book's author shares the author page's `@id` so the graph joins up.
  `smoke-dist.ts` checks it. Link: Found (1). Watch: impressions on `/authors/*` pages in
  Search Console, four weeks after deploy against the four before.
- 2026-12-17: every guide, author and program page ends with short answers to the
  questions readers ask, built from front matter and marked up as FAQPage, for AI answer
  engines and assistants that lift a direct answer under a question. Link: Found (1).
  Watch: AI referrals (chatgpt.com, perplexity.ai, copilot, gemini) to guide pages in GA4
  and impressions on question queries in Search Console once it is connected.
- 2026-12-17: Tolstoy's What Is Art? links the Penguin Classics paperback (Pevear and
  Volokhonsky), confirmed on Bookshop's product record for translators, publisher and format
  (Bookshop dates it 1 January 1996, the US release of the 1995 edition). Other guides with no
  ISBN wait: Google Books' daily quota was spent, and a guessed ISBN is not recorded. Link:
  Handed off (4).
- 2026-12-17: the Odyssey leads the "long winter" section of /gifts/, since the Nolan film
  has people looking for it, and wraps Emily Wilson's Norton paperback (confirmed on
  Bookshop's product record), the translation Nolan named, rather than the guide's
  Lattimore. A gift pick may now name one of a work's other editions by `isbn13`. The note
  was drafted by Claude at the owner's request and is marked in `src/lib/gifts.ts` for the
  owner to rewrite. Link: Handed off (4). Watch: `affiliate_click` with placement `gifts`
  on `homer-odyssey`.
- 2026-12-17: Augustine's On Christian Teaching links the Oxford World's Classics paperback
  (Green, 2008), confirmed on Bookshop. Checked and left: Sachs's Metaphysics (Bookshop dates
  the ISBN 1999, the guide 2002) and Rosen's Copernicus (the guessed ISBN is not on Bookshop).
  Link: Handed off (4).
- 2026-12-17: from 25 to 31 December the gift delivery line on guides and /gifts/ becomes a
  line for readers spending an Amazon or Bookshop.org gift card. Link: Handed off (4).
  Watch: `affiliate_click` on guide pages in the last week of December against the week
  before Christmas.
- 2026-12-17: A Doll's House, Hedda Gabler and The Master Builder link the Oxford World's
  Classics Four Major Plays (McFarlane and Arup, 2008), confirmed on Bookshop's product
  record. Alter's Wisdom Books was left alone: Bookshop sells the 2011 paperback and the
  guide names the 2010 edition, a near miss for the owner. Link: Handed off (4).
- 2026-12-17: eight guides whose recommended edition had no ISBN now link a product page: the
  Odyssey (Lattimore, Harper Perennial Modern Classics 2007) and Plutarch's Lives (Modern
  Library 2001, Volume 1, which holds the lives the reading lists assign) confirmed on
  Bookshop's product record for title, translator, publisher, year and format; the
  Declaration and five Bible books take the ISBN their siblings already carry for the same
  edition. The gift delivery line now gives Bookshop's own last day, Friday 18 December.
  Link: Handed off (4). Watch: `affiliate_click` on the Odyssey, which every list assigns.
- 2026-12-17: in gift season, shelf pages, programme pages, author pages with editions and
  /translations/ carry one line pointing to /gifts/ (`src/components/GiftNudge.astro`), so
  the gift guide is reachable from every page people browse while choosing, not only the
  footer, the home hero and guide pages. Drops with the season. Link: Handed off (4).
  Watch: visits to /gifts/ by referring page and `affiliate_click` with placement `gifts`.
- 2026-12-17: in gift season the gift guide and every guide page carry one line on getting
  the book there by Christmas, chosen by the reader's own date in the browser so it changes
  without a deploy: to the 18th, check Amazon's delivery estimate and pick Priority or UPS at
  Bookshop.org; from the 19th to the 24th, check Amazon's estimate or send the Kindle edition
  with "Buy for others". Nothing shows from the 25th. `src/components/GiftDelivery.astro`.
  Link: Handed off (4). Watch: `affiliate_click` on guide pages and `gifts` from the 19th to
  the 24th against the week before.
- 2026-12-16: rechecked every recommended ISBN on bookshop.org. 41 guides that pointed at an
  ebook ISBN or a delisted edition now carry the print ISBN of the same translation, checked
  against Bookshop's product record for publisher, translator and format, which also gives
  their Amazon button a real product page. 22 ISBNs that had stopped resolving on Bookshop
  (mostly Hackett) now fall back to a Bookshop search. Fourteen of the changed guides moved
  to a generated cover until `fetch-covers.ts --from-isbn` fetches the new jacket on the
  Mac. Link 4; watch Bookshop clicks that end in an order.
- 2026-12-16: /translations/ offers a Bookshop button beside Amazon on each row whose
  recommended ISBN Bookshop stocks, and on a phone the buttons sit under the pick in
  place of squeezing the title. Link: Handed off (4). Watch: `affiliate_click` with
  placement `translations` split by retailer.
- 2026-12-16: programme page rows carry a Bookshop link beside the Amazon one wherever
  Bookshop stocks the recommended ISBN (placement `program`, retailer `bookshop`). Link:
  Handed off (4). Watch: `affiliate_click` on programme pages split by retailer.
- 2026-12-16: the home page title carries the site's own query, "The Great Books List",
  and the book and author indexes name what they hold in place of "All the books" and
  "Authors". Link: Found and Chosen (1, 2). Watch: home page impressions for "great books
  list" once Search Console is connected.
- 2026-12-16: author page titles say what the page holds, templated from data: "Name:
  Books in Order and the Best Translations" (or Editions, or one title for a single work),
  falling back to the bare name past 70 characters; descriptions match. Link: Chosen (2).
  Watch: search click-through on author pages once Search Console is connected.
- 2026-12-16: the "Start here" card on each shelf page (themes, eras, forms, difficulty
  and length) names the book's recommended edition with an Amazon link, and a Bookshop
  link where stocked (placement `shelf`). Product pages only; 63 of 71 shelves qualify.
  Link: Handed off (4). Watch: `affiliate_click` with placement `shelf`.
- 2026-12-16: author pages list the recommended edition of each guided work under the
  shelf, with an Amazon link and, where Bookshop stocks it, a Bookshop link (placement
  `author`). Only product pages: a work whose pick has no ISBN is left out. 238 of 328
  author pages gain links; their descriptions already promised where to buy. Link: Handed
  off (4). Watch: `affiliate_click` with placement `author`.
- 2026-12-16: in gift season every guide page carries one line under its buy buttons
  pointing to /gifts/; the nineteen books on that page link to their own section of it.
  The choice of books moved to `src/lib/gifts.ts` so the page and the guides share it and
  the season test. Link: Handed off (4). Watch: visits to /gifts/ from guide pages and
  `affiliate_click` with placement `gifts` before Christmas; the line drops on the first
  deploy in January.
- 2026-12-15: /gifts/, a holiday gift guide of nineteen guided works whose recommended
  edition has an ISBN both retailers stock, grouped by who they suit, linked from the
  footer and, from mid November to the end of December, a line under the home hero. The
  one-line notes were drafted at the owner's request for the owner to review and rewrite;
  edition lines, reasons and links come from front matter. Placement `gifts`. Link:
  Handed off (4). Watch: `affiliate_click` with placement `gifts` before Christmas.
- 2026-12-15: started a trial that indexes every section of ten free texts, the most
  assigned works, to see whether bare chapters bring readers from Bing and ChatGPT. The
  list and the date to judge it by are in docs/search-plan.md (2d).
- 2026-12-15: worked the edition near-miss checklist against Bookshop's own product pages
  (Amazon could not be opened from the session). Nine rows matched on title, translator,
  publisher and format and were applied; thirteen were rejected (ebook, wrong book, wrong
  translation, another publisher or a reprint mill); fifteen are not on Bookshop or are near
  matches left for the owner to check on Amazon. Link: Confirmed (4). Watch: buy clicks
  on the nine.

- 2026-12-15: the "Read next" shelf keeps every curated pick first and tops a short list
  up from the scored picks, preferring guides no curated list names and offering only
  indexable guides. Guides linked from no other guide fell from 107 to 18; the smoke check
  now prints that count on every build. Link: Found (1). Watch: the smoke count, then
  impressions on the formerly stranded guides once Search Console is connected.
- 2026-12-15: `validate:content` checks the ISBN-13 check digit on every `isbn13` in a
  guide's front matter (none start 979). The Descartes Hackett volume (Cress, 4th edition)
  had a mistyped final digit in both Descartes guides; it is now the ISBN Hackett's
  edition carries, still listed as not stocked by Bookshop so that button stays a search.
  No Exit points at the Vintage International trade paperback (Gilbert and Abel, 1989)
  instead of a library rebind of it; Bookshop stocks it. Link: Confirmed (4). Watch:
  `affiliate_click` on the two Descartes guides and on No Exit.

- 2026-12-07: programme page rows link to the free text when the page is indexable, and
  each programme page links once to /translations/ (landing page to text or translations
  page to buy click). Watch: visits to /translations/ and text pages from programme pages,
  and `affiliate_click` with placement `text` or `translations`.
- 2026-11-30: re-ran the edition verifier on current master and removed the one ISBN it
  proved wrong (A Modest Proposal pointed at a different Penguin volume); the button falls
  back to search. Remaining near misses are left for the chairman. Watch: buy clicks on
  that guide.
- 2026-11-23: free text pages carry one quiet line under the text offering the guide's recommended edition, placement `text`, only where the work has a confirmed ISBN (reader on a text page, buy click). Watch: `affiliate_click` with placement `text`, and guide visits from text pages.
- 2026-11-16: /translations/ buy buttons carry placement `translations` (was `hub`), the page is
  indexed in site search as a Page, and the browse page links to it (search landing, buy click).
  Watch: `affiliate_click` with placement `translations`, search landings on the page.
- 2026-10-23: programme page titles keep the words "reading list" for Columbia and Great
  Books of the Western World, which had dropped them for length (search landing). Watch:
  search click-through on those two programme pages.
- 2026-10-21: `verify-editions.ts --checklist` writes the edition near misses to the
  gitignored `reports/edition-checklist.md`, one row each with the guide's edition, the
  catalogue record and plain Amazon and Bookshop product links; `--apply-checklist` writes
  only rows ticked accept. Link: Confirmed (4), the near-miss tail of backlog item 1.
  Watch: works with a product-page buy link once the owner works through the list.

- 2026-10-14: the cover on seven guides showed a different edition from the one the guide
  tells readers to buy; three now show the recommended edition's jacket, and four are back
  to a generated cover (Adam Bede has no image on Open Library; three more had only a scanned
  title page, which `fetch-covers.ts --match-edition` now rejects as mostly pale and
  unsaturated). `validate:content` now fails when `cover.isbn13` and
  `recommendedEdition.isbn13` differ, so it cannot return. Link: the
  reader's trust at the buy click. Watch: buy clicks on those seven guides.
- 2026-10-14: programme pages now name the recommended translation on every row and, where
  the ISBN gives a product page, carry one small Amazon link (placement `program`), so a
  student with a syllabus can buy without opening the guide (handed off). Watch: GA4
  `affiliate_click` with placement `program`, and landings on `/programs/*`.
- 2026-10-14: eight buy buttons opened Amazon's "Page Not Found" (ebook ISBNs). Seven now
  go to the print edition the guide names, confirmed on the product page itself, and
  Arabian Nights falls back to search, since the recommended translation is three volumes
  (handed off). Watch: buy clicks on those guides, which were earning nothing.
- 2026-10-14: edition finder made strict enough to run with `--apply`: translator, year,
  author, print evidence, publisher prefixes, combined volumes and collections all
  checked (handed off). Watch: future ISBN passes need no hand check of each match.
- 2026-10-13: replaced or removed five buy links that sold a different translation, or a
  different book, from the one the guide recommends (handed off). Watch: buy clicks on
  those guides do not fall now that the search fallback replaces a product page.
- 2026-10-13: confirmed ISBNs for eight recommended editions and removed two that sent
  buyers to print-on-demand reprints (handed off). Watch: buy clicks on those ten guides,
  and whether the product-page links convert where the search links did not.
- 2026-10-12: weekly growth report and this plan (measurement). Watch: `npm run growth`
  returns Search Console and GA4 data once the service account exists.
