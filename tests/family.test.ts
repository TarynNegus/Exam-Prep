import { describe, expect, it } from "vitest";
import { familyMode, isFamilyMember, mayUseSite } from "@/lib/family";

const family = { FAMILY_EMAILS: " Alex@Example.com, sam@example.com;kim@example.com " };

describe("family-only mode", () => {
  it("is off when FAMILY_EMAILS is unset or blank, so anyone may use the site", () => {
    expect(familyMode({})).toBe(false);
    expect(familyMode({ FAMILY_EMAILS: "  " })).toBe(false);
    expect(mayUseSite("stranger@example.com", {})).toBe(true);
    expect(isFamilyMember("stranger@example.com", {})).toBe(false);
  });

  it("admits only listed addresses, ignoring case and spacing", () => {
    expect(familyMode(family)).toBe(true);
    expect(isFamilyMember("alex@example.com", family)).toBe(true);
    expect(isFamilyMember(" SAM@example.com ", family)).toBe(true);
    expect(isFamilyMember("kim@example.com", family)).toBe(true);
    expect(mayUseSite("stranger@example.com", family)).toBe(false);
  });
});
