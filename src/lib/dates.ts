const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** A real calendar day as "YYYY-MM-DD", or null. A half-typed year such as 0020 is not a date yet. */
export function readDate(value: unknown): string | null {
  if (typeof value !== "string" || !/^(19|20)\d\d-\d\d-\d\d$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? value : null;
}

/** "March 2023", or "March 14, 2023" with the day. */
export function formatDate(date: string, withDay = false): string {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  return `${MONTHS[month - 1]} ${withDay ? `${day}, ` : ""}${year}`;
}
