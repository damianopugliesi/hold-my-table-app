/**
 * Test helpers for accessible names that include the item name ("Azioni area Sala"). Tests never
 * dictate the copy: they match the item name (and other parts) inside the name, not the phrase.
 */
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Matches a name that contains every part, in any order. */
export const nameContaining = (...parts: string[]) =>
  new RegExp(parts.map((part) => `(?=.*${escape(part)})`).join(""), "s");

/** Matches a name that starts with `text` (trimmed), so "Modifica" also matches "Modifica Sala". */
export const nameStarting = (text: string) => new RegExp(`^${escape(text.trim())}`);

/** The names that appear more than once in a list of accessible names. */
export const duplicates = (names: string[]) =>
  names.filter((name, index) => names.indexOf(name) !== index);
