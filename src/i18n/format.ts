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

/** Long date (day, month name, year) in the active language and the given time zone. */
export function formatDate(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat(locale(), {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone,
  }).format(date);
}
