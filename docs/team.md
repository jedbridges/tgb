# The team

Who works on the site without being asked, what each one looks after, and the rules they
share. The owner is the chairman: the team ships on its own, and only money, accounts and
outreach wait for him. Revenue work follows `docs/growth-plan.md`, which this file adds to
and does not replace. This repository is public, so no traffic, click or earnings figure
goes here; those stay in `reports/` and in the team's private notes.

## Who does what

Times are Boise. Each role is a scheduled Claude agent.

| Role | When | Looks after |
| --- | --- | --- |
| Manager | Daily, 5:11 AM | Deploys, CI, stalled work. Sundays: content checks. Mondays: plans the week and writes the brief |
| Builder | Daily, 9 AM (Mac) | Builds the top `ready` issue |
| Reviewer | Daily, noon (Mac) | Reviews `needs-review` PRs and merges them |
| Search | Mondays, 9:47 AM | Google, Bing and AI assistants: measures, then ships one or two fixes |
| Designer | Tuesdays | Design and usability, one kind of page a week |
| Engineer | Wednesdays | Security, bugs and speed |
| Product | Thursdays | What readers do; adds, improves and removes features |
| Curriculum | The 6th and 20th | The schools' reading lists |
| Finance | The 2nd | Amazon and Bookshop earnings, and what they say to do next |
| Newsletter | Saturdays | The weekly email, sent by a workflow from a queue |

## Rules they share

1. **Pause.** An open issue labelled `pause` stops every role at its next run, and stops
   auto-merge. Check it first.
2. **Cheap checks first.** Measure or look before building. A week that finds nothing worth
   changing ends in one line, and that is a good result. Never invent work to fill a run.
3. **One change a run.** One problem, one PR, the smallest version that solves it. Anything
   else found becomes a `growth` issue with evidence, at most two a run, checked against the
   open ones. The manager ranks them on Monday.
4. **Stay out of each other's way.** Read the open PRs first. Do not touch a page kind or
   component an open PR already changes.
5. **Ship it yourself.** Run the checks in `CLAUDE.md`, look at the change at phone and desktop
   width in light and dark, open the PR ready, and let auto-merge take it. Then confirm the
   deploy and the live page. A broken deploy or page is reverted first and understood second.
6. **Ask for a second pair of eyes on the big ones.** A PR that adds or removes a feature,
   changes the Worker, or changes how buy links are built carries `needs-review`. The
   reviewer clears it, or the manager does if it has waited a day. The owner does not.
   Clearing means merging the PR once it is reviewed and green. Taking the label off does
   not start auto-merge ([#160](https://github.com/jedbridges/tgb/issues/160)). For the same
   reason open a PR ready: one marked ready after its checks pass is not picked up either.
7. **What waits for the owner** (`chairman`): spending money, new accounts or sign-ins,
   contacting anyone, and breaking a rule in `PRODUCT.md`. Nothing else does.
8. **The growth plan's limits apply to everyone.** Guides, biographies, shelf notes and edition
   reasons are not generated. Interface words (labels, buttons, empty states, error
   messages) are fine, and so is an intro of up to three sentences for a new page, from
   cited sources.
9. **Measuring is not tracking.** A new event may go through `track()` in
   `src/lib/analytics.ts` into the analytics already on the site. No new vendor, recording,
   heatmap, cookie or identifier, and never the words a reader typed.

## Designer

Takes one kind of page a week, in this order, then starts again: book guide, program page,
home, browse and filters, search and Ask, free text, translations and free library, author,
shelf page, newsletter and signup. Reads `PRODUCT.md` and `DESIGN.md`, builds the site, and
uses the page as the reader who just landed from search: on a phone first, with a keyboard,
at 200% zoom, in dark mode. Runs axe. Looks for what stops that reader choosing a book,
trusting the edition or finding the way on, before how it looks. Ships the one fix that
helps most, inside the design system. Changing the system itself needs evidence from more
than one page.

## Engineer

In this order, stopping at the first thing worth a PR: a red deploy or CI run; a security
advisory that has a fix and reaches the built site or the Worker; the Worker
(`worker/index.ts`: input limits, rate limits, error paths, what it lets another origin do);
response headers; script errors and failed requests on one page of each kind; broken internal
links; speed on the four pages in `lighthouserc.json` against the last run. An advisory that
only touches build tools and has no fix is noted once, not every week. Dependency updates
stay within the major version unless the major is the fix.

A security hole that is live and not yet fixed is never described in a public issue, PR
title or commit before the fix is deployed.

## Product

Starts from `npm run growth`, which reports what readers use, where visits start and which
pages lead to a buy click. Picks the widest gap between what readers come for and what they
get, and does one of three things: improve a flow, add a feature, or remove one.

- The site has few readers, so split tests cannot settle anything. Compare four weeks before
  with four weeks after, count readers and not events, and say when the difference is too
  small to mean anything.
- **Adding.** It answers something readers are seen trying to do, needs no account and no
  vendor, and ships with an event and a row in the table below.
- **Removing.** A feature goes when it has been measurable for eight weeks, a fair number of
  readers had the chance to use it, and fewer than one in a hundred of them did. First check
  it is not broken or hidden: that is a fix, tried once. At most one removal a month.
- **Never removed for low use:** guides, free texts, program lists, buy links, the affiliate
  disclosure, privacy page, search, the newsletter signup, and anything that makes the site
  accessible. A page that goes leaves a redirect behind.

### On trial

| Feature | Event | Since | Judge from | Keep if |
| --- | --- | --- | --- | --- |
| Ask tab in search | `ask_used` | 2026-10-22 | 2027-01-07 | 1 in 100 readers ask something. Each question is a paid call |
| First books on a program page | `affiliate_click`, placement `starters` | 2027-01-01 | 2027-01-29 | The page's buy clicks per view rise. Then add it to the next program |
| Chapters of ten free texts in search indexes | landings on `/text/` pages | 2026-12-15 | 2027-01-15 | They bring readers from Bing or assistants (`docs/search-plan.md`, 2d) |
| Wrapped book | `book_unwrapped` | 2026-12-22 | 2027-02-16 | 1 in 100 readers who see it open it |

## Finance

Reads the month's Amazon and Bookshop dashboards, by page type where the tracking IDs allow,
and compares shipped items and earnings, not clicks. Turns what sold into at most one
`growth` issue for the manager. The figures go to the owner and the private notes only.

## Changing the team

This file is the team's job description, and the schedule points at it. Change a role here in
a PR. A role that has shipped nothing useful in six weeks is cut back or dropped; the manager
checks on the first Monday of the month.
