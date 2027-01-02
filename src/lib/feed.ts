/** How many videos one request brings. The feed itself has no cap: pages are read until none are left. */
export const FEED_PAGE_SIZE = 30;

/**
 * Reads a list page by page until a page comes back empty, so the total is never capped.
 * `onPage` gets every page as soon as it arrives (an empty first page too); `keepGoing` stops a stale read.
 */
export async function readAllPages<T>(
  fetchPage: (from: number, to: number) => Promise<T[]>,
  onPage: (rows: T[], first: boolean) => void | Promise<void>,
  keepGoing: () => boolean = () => true,
  pageSize: number = FEED_PAGE_SIZE
): Promise<void> {
  let offset = 0;
  while (keepGoing()) {
    const rows = await fetchPage(offset, offset + pageSize - 1);
    if (!keepGoing()) return;
    if (rows.length === 0) {
      if (offset === 0) await onPage(rows, true);
      return;
    }
    await onPage(rows, offset === 0);
    offset += rows.length;
  }
}

/** Adds the rows that are not in the list yet, keeping the list's order. */
export function appendNew<T extends { id: string }>(current: T[], more: T[]): T[] {
  const known = new Set(current.map((item) => item.id));
  const fresh = more.filter((item) => !known.has(item.id) && known.add(item.id));
  return fresh.length === 0 ? current : [...current, ...fresh];
}

/**
 * Feed order while more videos arrive: what is already on screen keeps its place,
 * newly loaded videos go after it in their ranked order, removed ones drop out.
 */
export function mergeFeedOrder(shown: string[], ranked: string[]): string[] {
  const present = new Set(ranked);
  const kept = shown.filter((id) => present.has(id));
  const known = new Set(kept);
  return [...kept, ...ranked.filter((id) => !known.has(id))];
}
