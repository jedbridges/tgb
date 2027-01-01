/**
 * Amazon tracking IDs, one per kind of page. Amazon hides which titles sold at this volume,
 * but its report counts orders per tracking ID, so this is what ties a sale to the kind of
 * page that earned it. The IDs are public, since every buy link prints one, and they belong
 * to one Associates store: a build with any other store's tag uses that tag everywhere.
 */
const STORE = 'tgb0fe-20';
const PAGE_TAGS = { guides: 'tgb-guides-20', lists: 'tgb-lists-20', gifts: 'tgb-gifts-20', other: 'tgb-other-20' } as const;

export type PageKind = keyof typeof PAGE_TAGS;

export const pageTag = (storeTag: string, page: PageKind) => (storeTag === STORE ? PAGE_TAGS[page] : storeTag);
