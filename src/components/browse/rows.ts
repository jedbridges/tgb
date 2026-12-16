/*
 * The catalogue rows the browse island filters, handed over without going through props.
 *
 * Astro serialises an island's props into an HTML attribute, wrapping every value in a
 * type tag and escaping every quote. For 689 rows that came to about 700 kB of the
 * /books/ page, more than a third of its HTML, which a phone had to download and parse
 * before the shelf was usable. The same rows as plain JSON in one script element are a
 * fraction of that, and the browser parses them only when the island hydrates.
 *
 * The page writes the element and calls provideRows during its own render, so the
 * server render of the island sees the same rows the browser will read back.
 */
import type { CatalogRow } from '~/lib/catalog';

export const ROWS_ID = 'browse-rows';

let serverRows: CatalogRow[] = [];

export function provideRows(rows: CatalogRow[]): void {
  serverRows = rows;
}

/** JSON for the script element; `<` is escaped so no value can close the element. */
export function rowsJson(rows: CatalogRow[]): string {
  return JSON.stringify(rows).replace(/</g, '\\u003c');
}

export function readRows(): CatalogRow[] {
  if (typeof document === 'undefined') return serverRows;
  const el = document.getElementById(ROWS_ID);
  try { return el?.textContent ? (JSON.parse(el.textContent) as CatalogRow[]) : []; } catch { return []; }
}
