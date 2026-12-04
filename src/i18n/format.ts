import { i18n } from "./index";

function locale(): string {
  return i18n.language === "en" ? "en-US" : "it-IT";
}

/** 24-hour "HH:mm" in the given IANA time zone, independent of the UI language. */
export function formatTime(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
  }).format(date);
}

function yearIn(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone }).format(date);
}

/**
 * Long date with weekday (day, month name) in the active language and the given time zone.
 * The year is added only when it differs from the year of `now` in the same zone.
 * Italian starts with an upper-case weekday and has no comma ("Giovedì 3 dicembre").
 */
export function formatDate(date: Date, timeZone: string, now: Date = new Date()): string {
  const showYear = yearIn(date, timeZone) !== yearIn(now, timeZone);
  const text = new Intl.DateTimeFormat(locale(), {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(showYear ? { year: "numeric" as const } : {}),
    timeZone,
  }).format(date);
  if (i18n.language === "en") return text;
  return (text.charAt(0).toLocaleUpperCase("it-IT") + text.slice(1)).replace(",", "");
}
