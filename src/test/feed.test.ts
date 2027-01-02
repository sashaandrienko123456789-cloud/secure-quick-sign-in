import { describe, expect, it, vi } from "vitest";

import { appendNew, mergeFeedOrder, readAllPages } from "@/lib/feed";

const rows = (count: number) => Array.from({ length: count }, (_, i) => ({ id: `v${i}` }));

describe("feed without a video limit", () => {
  it("loads every video, not only the first 50", async () => {
    const all = rows(137);
    const fetchPage = vi.fn(async (from: number, to: number) => all.slice(from, to + 1));
    let loaded: Array<{ id: string }> = [];
    await readAllPages(fetchPage, (page) => { loaded = appendNew(loaded, page); });
    expect(loaded).toHaveLength(137);
    expect(loaded.map((row) => row.id)).toEqual(all.map((row) => row.id));
  });

  it("shows the first page before the rest is read", async () => {
    const all = rows(70);
    const firsts: boolean[] = [];
    const sizes: number[] = [];
    await readAllPages(async (from, to) => all.slice(from, to + 1), (page, first) => { firsts.push(first); sizes.push(page.length); });
    expect(firsts).toEqual([true, false, false]);
    expect(sizes).toEqual([30, 30, 10]);
  });

  it("reports an empty feed once and stops a stale read", async () => {
    const onEmpty = vi.fn();
    await readAllPages(async () => [], onEmpty);
    expect(onEmpty).toHaveBeenCalledExactlyOnceWith([], true);

    let alive = true;
    const onPage = vi.fn(() => { alive = false; });
    await readAllPages(async (from, to) => rows(200).slice(from, to + 1), onPage, () => alive);
    expect(onPage).toHaveBeenCalledTimes(1);
  });

  it("never repeats a video that two pages both returned", () => {
    expect(appendNew([{ id: "a" }, { id: "b" }], [{ id: "b" }, { id: "c" }]).map((row) => row.id)).toEqual(["a", "b", "c"]);
  });

  it("keeps the videos on screen in place when more arrive", () => {
    expect(mergeFeedOrder(["b", "a", "c"], ["d", "a", "e", "b", "c"])).toEqual(["b", "a", "c", "d", "e"]);
    expect(mergeFeedOrder(["b", "a", "c"], ["c", "b"])).toEqual(["b", "c"]);
  });
});
