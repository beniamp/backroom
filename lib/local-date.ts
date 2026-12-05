export function localDateInTimeZone(timeZone: string, now = new Date()) {
  let dateParts: Intl.DateTimeFormatPart[];

  try {
    dateParts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
  } catch {
    // Fall back to UTC if a stored profile timezone is invalid.
    dateParts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
  }

  const date = Object.fromEntries(dateParts.map(({ type, value }) => [type, value]));
  return `${date.year}-${date.month}-${date.day}`;
}
