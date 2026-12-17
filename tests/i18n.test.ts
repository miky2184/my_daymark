import { describe, expect, it } from "vitest";
import { LOCALES, intlTag, localeFromAcceptLanguage, normalizeLocale } from "@/lib/i18n/config";
import { getFormat } from "@/lib/i18n/format";
import { getMessages } from "@/lib/i18n/messages";

describe("locale config", () => {
  it("normalizes stored tags and unknown values", () => {
    expect(normalizeLocale("it-IT")).toBe("it");
    expect(normalizeLocale("en-GB")).toBe("en");
    expect(normalizeLocale("it_IT")).toBe("it");
    expect(normalizeLocale("de")).toBe("en");
    expect(normalizeLocale(undefined)).toBe("en");
    expect(intlTag("it")).toBe("it-IT");
  });

  it("picks the best supported language from Accept-Language", () => {
    expect(localeFromAcceptLanguage("it-IT,it;q=0.9,en-US;q=0.8")).toBe("it");
    expect(localeFromAcceptLanguage("de-DE,en;q=0.5,it;q=0.7")).toBe("it");
    expect(localeFromAcceptLanguage("fr,de")).toBe("en");
    expect(localeFromAcceptLanguage("it;q=0")).toBe("en");
    expect(localeFromAcceptLanguage(null)).toBe("en");
  });
});

describe("formatting", () => {
  it("formats numbers per locale", () => {
    expect(getFormat("en").int(12500.4)).toBe("12,500");
    expect(getFormat("it").int(12500.4)).toBe("12.500");
  });

  it("formats calendar days without timezone drift", () => {
    expect(getFormat("en").date.weekdayLong("2026-12-16")).toBe("Wednesday");
    expect(getFormat("it").date.weekdayLong("2026-12-16")).toBe("mercoledì");
    expect(getFormat("it").date.dayMonth("2026-12-16")).toBe("16 dicembre");
    expect(getFormat("it").cap("mercoledì")).toBe("Mercoledì");
  });

  it("labels relative days in the right language", () => {
    const f = getFormat("it");
    expect(f.relativeDay("2026-12-16", "2026-12-16")).toBe("Oggi");
    expect(f.relativeDay("2026-12-15", "2026-12-16")).toBe("Ieri");
    expect(f.relativeDay("2026-12-13", "2026-12-16")).toBe("domenica");
    expect(f.relativeDay("2026-11-01", "2026-12-16")).toBe("1 novembre");
  });
});

/** Structural parity: every key in English exists in every language with the same kind of value. */
function shape(v: unknown): unknown {
  if (typeof v === "function") return "fn";
  if (typeof v === "string") return "str";
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)]));
  return typeof v;
}

describe("message catalogue", () => {
  it("has the same keys and value kinds in every language", () => {
    const en = shape(getMessages("en"));
    for (const l of LOCALES) expect(shape(getMessages(l))).toEqual(en);
  });

  it("has no empty strings", () => {
    const empty: string[] = [];
    const walk = (v: unknown, path: string) => {
      if (typeof v === "string" && !v.trim()) empty.push(path);
      else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, `${path}.${k}`);
    };
    for (const l of LOCALES) walk(getMessages(l), l);
    expect(empty).toEqual([]);
  });
});
