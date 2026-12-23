/**
 * A results page shows about 160 characters of description. Templated descriptions are built
 * from data of very different lengths (a long edition name, a long section heading), so a
 * page gives its candidates from most to least complete and gets the first that fits. The
 * last candidate is used as it is when none fits: it is never cut mid-sentence.
 */
export const MAX_DESCRIPTION = 160;
export function fitDescription(...candidates: string[]): string {
  return candidates.find((c) => c.length <= MAX_DESCRIPTION) ?? candidates[candidates.length - 1];
}

/** A long section heading cut at a word, for the one description that has no room for it whole. */
export function clip(text: string, max = 50): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max).replace(/\s+\S*$/, '').replace(/[\s,;:.\-]+$/, '');
  return `${cut}...`;
}
