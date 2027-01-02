import { describe, expect, it } from "vitest";

import { mergeSavedProfile } from "@/lib/profile";
import type { Profile } from "@/lib/types";

describe("saving the profile", () => {
  it("keeps the avatar and banner when the username is changed", () => {
    const shown: Profile = { id: "u1", username: "old_name", display_name: "Саша", avatar_url: "https://files.example/signed/avatar.jpg?token=1", banner_url: "https://files.example/signed/banner.jpg?token=1", bio: null, status: "на связи", created_at: "2027-01-01T00:00:00Z" };
    const saved: Profile = { ...shown, username: "new_name", avatar_url: "u1/avatar.jpg", banner_url: "u1/banner.jpg" };
    const result = mergeSavedProfile(shown, saved);
    expect(result.username).toBe("new_name");
    expect(result.avatar_url).toBe(shown.avatar_url);
    expect(result.banner_url).toBe(shown.banner_url);
  });
});
