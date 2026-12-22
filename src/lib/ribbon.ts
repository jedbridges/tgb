/*
 * A ribbon in each free text: the part a reader was in and the paragraph at the top of the
 * screen. It lives in the reader's own browser and goes nowhere else (see /privacy/). A
 * paragraph rather than a scroll position, because it survives a different screen, a
 * different type size and a rotated phone.
 */
const KEY = 'tgb-ribbons';
/** Enough for anyone's bedside table; past it the ribbon untouched longest is dropped. */
const MAX = 20;

export interface Ribbon { section: string; heading: string; para: number; at: number }
type Ribbons = Record<string, Ribbon>;

function all(): Ribbons {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return v && typeof v === 'object' ? v : {};
  } catch { return {}; }
}
function keep(r: Ribbons) {
  try { localStorage.setItem(KEY, JSON.stringify(r)); } catch { /* private mode: no ribbon */ }
}
export function ribbonFor(work: string): Ribbon | undefined {
  const r = all()[work];
  return r && typeof r.section === 'string' && typeof r.heading === 'string' ? r : undefined;
}
export function placeRibbon(work: string, ribbon: Omit<Ribbon, 'at'>) {
  const next = { ...all(), [work]: { ...ribbon, at: Date.now() } };
  keep(Object.fromEntries(Object.entries(next).sort(([, a], [, b]) => b.at - a.at).slice(0, MAX)));
}
export function removeRibbon(work: string) {
  const { [work]: _, ...rest } = all();
  keep(rest);
}
/** Where the ribbon opens: the part, at the paragraph. */
export const ribbonUrl = (work: string, r: Ribbon) => `/books/${work}/text/${encodeURIComponent(r.section)}/#ribbon`;
