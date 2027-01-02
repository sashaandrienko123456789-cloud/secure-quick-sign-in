import { describe, expect, it } from "vitest";

import { AUTH_TEXTS, LANGS, pickLang } from "@/lib/i18n";
import { LEGAL_DOCS } from "@/lib/legal";

describe("sign-in language", () => {
  it("keeps the saved choice, else follows the device, else is Russian", () => {
    expect(pickLang("pl", ["en-US"])).toBe("pl");
    expect(pickLang(null, ["de-DE", "uk-UA", "en"])).toBe("uk");
    expect(pickLang("xx", ["de-DE"])).toBe("ru");
    expect(pickLang(null, [])).toBe("ru");
  });

  it("offers Ukrainian, Russian, English, Polish and Kazakh, each with its texts and both documents", () => {
    expect(LANGS.map((lang) => lang.id)).toEqual(["uk", "ru", "en", "pl", "kk"]);
    for (const { id } of LANGS) {
      expect(AUTH_TEXTS[id].submitLogin).not.toBe("");
      expect(LEGAL_DOCS[id].terms.blocks.length).toBeGreaterThan(5);
      expect(LEGAL_DOCS[id].privacy.blocks.length).toBeGreaterThan(5);
    }
  });
});
