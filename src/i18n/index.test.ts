/**
 * Assumed public API (task 01-03), `src/i18n/index.ts`:
 * - `export default i18n` and `export { i18n }`: the initialised i18next instance, initialised
 *   synchronously on import (no await needed; use `initImmediate: false` / bundled resources).
 * - `export function setLanguage(lng: 'it' | 'en'): Promise<void>` changes the active language.
 * - Default and fallback language: 'it'. Default namespace: 'common'. Namespaces: common, auth,
 *   onboarding, today, reservations, floor, settings, resources bundled from
 *   `src/i18n/locales/{it,en}/<ns>.json`.
 * - `i18n.language` reflects the active language ('it' | 'en').
 * - Keys are used as `t('<ns>:<key.path>')`.
 */
import * as fs from "fs";
import * as path from "path";

import i18n, { setLanguage } from "./index";

const LOCALES_DIR = path.join(__dirname, "locales");

type Json = { [key: string]: Json | string };

function flatten(obj: Json, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") out[full] = value;
    else Object.assign(out, flatten(value, full));
  }
  return out;
}

function read(lng: "it" | "en", ns: string): Record<string, string> {
  return flatten(
    JSON.parse(fs.readFileSync(path.join(LOCALES_DIR, lng, `${ns}.json`), "utf8")) as Json,
  );
}

const NAMESPACES = ["common", "auth", "onboarding", "today", "reservations", "floor", "settings"];
// The i18n instance is typed with the Italian keys; tests iterate dynamic keys from disk.
const t = (key: string): string => (i18n.t as (k: string) => string)(key);

afterEach(async () => {
  await setLanguage("it");
});

describe("language", () => {
  it("is Italian by default", () => {
    expect(i18n.language).toBe("it");
    for (const ns of NAMESPACES) {
      for (const [key, value] of Object.entries(read("it", ns))) {
        expect(t(`${ns}:${key}`)).toBe(value);
      }
    }
  });

  it('returns English after setLanguage("en")', async () => {
    await setLanguage("en");
    expect(i18n.language).toBe("en");
    for (const ns of NAMESPACES) {
      for (const [key, value] of Object.entries(read("en", ns))) {
        expect(t(`${ns}:${key}`)).toBe(value);
      }
    }
  });

  it("actually differs between Italian and English", async () => {
    const itTexts = NAMESPACES.flatMap((ns) => Object.values(read("it", ns)));
    const enTexts = NAMESPACES.flatMap((ns) => Object.values(read("en", ns)));
    expect(itTexts).not.toEqual(enTexts);
  });

  it('switches back to Italian with setLanguage("it")', async () => {
    await setLanguage("en");
    await setLanguage("it");
    expect(i18n.language).toBe("it");
    const [key, value] = Object.entries(read("it", "common"))[0];
    expect(t(`common:${key}`)).toBe(value);
  });

  it('uses "common" as default namespace', () => {
    const [key, value] = Object.entries(read("it", "common"))[0];
    expect(t(key)).toBe(value);
  });
});

describe("missing keys", () => {
  it("fall back to the key itself at runtime (never throws)", () => {
    expect(t("common:this.key.does.not.exist")).toBe("this.key.does.not.exist");
  });
});
