import { describe, expect, it } from "vitest";

import { putFirst } from "@/lib/feed";

describe("publishing a video", () => {
  it("shows the just published video first in the feed", () => {
    expect(putFirst(["old", "older", "new"], "new")).toEqual(["new", "old", "older"]);
  });

  it("leaves the feed as it was when nothing was just published", () => {
    expect(putFirst(["old", "older"], null)).toEqual(["old", "older"]);
    expect(putFirst(["old", "older"], "not-loaded-yet")).toEqual(["old", "older"]);
  });
});
