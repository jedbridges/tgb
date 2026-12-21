// @ts-check
import { defineConfig } from 'astro/config';
import preact from '@astrojs/preact';
import { readdirSync, readFileSync } from 'node:fs';
import sitemap from '@astrojs/sitemap';
import pagefind from 'astro-pagefind';
import { lastModifiedForPath } from './src/lib/lastmod.ts';
import { textPageIndexable } from './src/lib/passages.ts';
import { loadEnv } from 'vite';

/*
 * astro.config runs before Astro loads .env into import.meta.env, so process.env here only
 * ever held what the shell exported. A local build therefore silently fell back to the dev
 * origin and shipped it: canonicals, the sitemap and every share image on the deployed site
 * read http://localhost:4321. loadEnv reads the .env file the same way Vite does, so the
 * file is now the single place the origin is declared, and scripts/smoke-dist.ts fails the
 * build if it is still missing.
 */
const env = loadEnv(process.env.NODE_ENV ?? 'production', process.cwd(), '');
const SITE_URL = process.env.SITE_URL || env.SITE_URL;
const site = (SITE_URL || 'http://localhost:4321').replace(/\/$/, '');
// Hand it to the rest of the build, which reads process.env.
if (SITE_URL) process.env.SITE_URL = SITE_URL;
for (const k of ['AMAZON_ASSOCIATE_TAG', 'BOOKSHOP_AFFILIATE_ID', 'PUBLIC_GA4_ID'])
  if (!process.env[k] && env[k]) process.env[k] = env[k];

/*
 * The sitemap is a request, not an inventory: it says which pages we want judged. A work
 * still marked a catalogue stub is noindexed on the page itself and dropped here, so that
 * a shelf of entries with no guide written yet cannot be weighed against the ones that do
 * and read as a thin affiliate site. A work rejoins both the moment its status stops
 * being 'stub'. As of this commit every one of the 689 has a guide and the set is empty,
 * which is the state this is meant to protect rather than a reason to delete it.
 *
 * Read with a regex rather than a YAML parser because astro.config runs before the content
 * layer exists, and the only field needed is one line of frontmatter.
 */
const stubSlugs = new Set(
  readdirSync('src/content/works')
    .filter((f) => f.endsWith('.md'))
    .filter((f) => /^status:\s*stub\s*$/m.test(readFileSync(`src/content/works/${f}`, 'utf8')))
    .map((f) => f.replace(/\.md$/, '')),
);

/* Authors with one work on the lists are noindexed on their page (src/pages/authors/[slug].astro
   says why) and left out of the sitemap here. Counted the same way that page counts. */
const worksPerAuthor = new Map();
for (const f of readdirSync('src/content/works').filter((f) => f.endsWith('.md'))) {
  const id = readFileSync(`src/content/works/${f}`, 'utf8').match(/^author:\s*["']?([^\s"']+)/m)?.[1];
  if (id) worksPerAuthor.set(id, (worksPerAuthor.get(id) ?? 0) + 1);
}

export default defineConfig({
  site,
  output: 'static',
  trailingSlash: 'always',
  /*
   * Fetch the page before the click.
   *
   * A book on the shelf lifts under the pointer and then sat there while the browser went
   * and got the page it was already pointing at. Hovering a link now starts the fetch, so
   * by the time the click lands the document is usually in the cache and the transition has
   * something to transition to. It costs one small script and only fires on hover, so a
   * reader scrolling past 689 books downloads nothing.
   */
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
  build: { format: 'directory' },
  integrations: [
    preact(),
    sitemap({
      filter: (page) => {
        if (page.includes('/404')) return false;
        // The two pages Buttondown redirects to after a signup. They are noindexed on the
        // page itself, and they are meaningless to anyone arriving from search.
        if (/\/(subscribed|welcome)\/?$/.test(page)) return false;
        // The type specimen is a working page for the site's own typography, noindexed on
        // the page itself; listing it here told search the opposite.
        if (/\/type\/?$/.test(page)) return false;
        // A text page is listed only when the guide marks a passage in it, and so it carries
        // commentary of its own (docs/search-plan.md, 2d); bare Gutenberg text is noindexed.
        if (/\/books\/[^/]+\/text\//.test(page)) return textPageIndexable(new URL(page).pathname);
        const au = page.match(/\/authors\/([^/]+)\/?$/);
        if (au) return (worksPerAuthor.get(au[1]) ?? 0) > 1;
        const m = page.match(/\/books\/([^/]+)\/?$/);
        return !(m && stubSlugs.has(m[1]));
      },
      /* lastmod from git, per page, so a crawler can tell a guide rewritten yesterday from
         one untouched since launch. Pages with no known source get no date, not a fake one. */
      serialize: (item) => {
        const lastmod = lastModifiedForPath(new URL(item.url).pathname);
        return lastmod ? { ...item, lastmod } : item;
      },
    }),
    pagefind(),
  ],
  image: {
    // One modern format. The jpg fallbacks were 362 files nothing current requests.
    formats: ['webp'],
  },
  vite: {
    build: {
      assetsInlineLimit: 0,
      /*
       * Who the stylesheets are written for. Astro builds for esnext, and the CSS minifier
       * takes that literally: it dropped every -webkit-backdrop-filter as redundant and
       * left light-dark() as it was. Safari before 18 knows only the prefixed blur, and
       * Safari before 17.5 has no light-dark() at all, so on an iPhone a year or two old
       * every colour token was invalid and the frosted bars were flat. These are Vite's
       * own Baseline targets: the minifier now keeps the prefixes and writes fallbacks
       * for what those browsers lack.
       */
      cssTarget: ['chrome111', 'edge111', 'firefox114', 'safari16.4', 'ios16.4'],
    },
  },
});
