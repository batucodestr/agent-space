import { describe, expect, it } from "vitest";
import { en } from "./en";
import { tr } from "./tr";
import { translate } from "./index";

describe("i18n", () => {
  it("English defines every Turkish key and nothing extra", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(tr).sort());
    for (const [k, v] of Object.entries(en)) expect(v, k).not.toBe("");
  });
  it("placeholders match between languages", () => {
    const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
    for (const k of Object.keys(tr) as (keyof typeof tr)[]) expect(ph(en[k]), k).toBe(ph(tr[k]));
  });
  it("substitutes variables and defaults to Turkish", () => {
    expect(translate("tr", "vault.current", { detail: "x" })).toBe("Şu an: x");
    expect(translate("en", "nav.office")).toBe("Office");
  });
});
