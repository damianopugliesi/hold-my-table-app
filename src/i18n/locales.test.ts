/**
 * Assumed public API (task 01-03), to be implemented by frontend-dev:
 * - Locale data lives in `src/i18n/locales/{it,en}/<ns>.json` for exactly these 7 namespaces:
 *   common, auth, onboarding, today, reservations, floor, settings.
 * - Each file is a JSON object (nested objects allowed) whose leaf values are non-empty strings.
 * - Every namespace has at least one key in both languages.
 * - Interpolation placeholders ({{name}}) must be identical in it and en for the same key.
 *
 * This test reads the JSON files from disk: it fails if any file is missing.
 */
import * as fs from "fs";
import * as path from "path";

const NAMESPACES = [
  "common",
  "auth",
  "onboarding",
  "today",
  "reservations",
  "floor",
  "settings",
] as const;
const LOCALES_DIR = path.join(__dirname, "locales");

type Json = { [key: string]: Json | string };

function load(lng: "it" | "en", ns: string): Json {
  const file = path.join(LOCALES_DIR, lng, `${ns}.json`);
  return JSON.parse(fs.readFileSync(file, "utf8")) as Json;
}

function flatten(obj: Json, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") out[full] = value;
    else Object.assign(out, flatten(value, full));
  }
  return out;
}

function placeholders(text: string): string[] {
  return (text.match(/\{\{\s*[^}]+?\s*\}\}/g) ?? []).map((p) => p.replace(/\s/g, "")).sort();
}

describe.each(NAMESPACES)('locale namespace "%s"', (ns) => {
  it("has an Italian and an English file", () => {
    expect(fs.existsSync(path.join(LOCALES_DIR, "it", `${ns}.json`))).toBe(true);
    expect(fs.existsSync(path.join(LOCALES_DIR, "en", `${ns}.json`))).toBe(true);
  });

  it("has the same keys in it and en (both directions)", () => {
    const itKeys = Object.keys(flatten(load("it", ns))).sort();
    const enKeys = Object.keys(flatten(load("en", ns))).sort();
    expect(itKeys.length).toBeGreaterThan(0);
    expect(enKeys.filter((k) => !itKeys.includes(k))).toEqual([]);
    expect(itKeys.filter((k) => !enKeys.includes(k))).toEqual([]);
  });

  it("has only non-empty string values", () => {
    for (const lng of ["it", "en"] as const) {
      for (const [key, value] of Object.entries(flatten(load(lng, ns)))) {
        expect({ lng, key, empty: value.trim() === "" }).toEqual({ lng, key, empty: false });
      }
    }
  });

  it("uses the same interpolation placeholders in it and en", () => {
    const it = flatten(load("it", ns));
    const en = flatten(load("en", ns));
    for (const key of Object.keys(it)) {
      if (key in en)
        expect({ key, p: placeholders(en[key]) }).toEqual({ key, p: placeholders(it[key]) });
    }
  });
});

it("does not contain unexpected namespace files", () => {
  for (const lng of ["it", "en"]) {
    const files = fs.readdirSync(path.join(LOCALES_DIR, lng)).filter((f) => f.endsWith(".json"));
    expect(files.map((f) => f.replace(".json", "")).sort()).toEqual([...NAMESPACES].sort());
  }
});
