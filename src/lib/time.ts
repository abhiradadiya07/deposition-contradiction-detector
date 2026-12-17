import type { FactReading } from "./types";

type ClockTime = NonNullable<FactReading["time"]>;

const DAY = 24 * 60;

/** How far a stated time could reasonably be off, in minutes. */
export const ALLOWANCE = { exact: 5, plain: 15, vague: 30 } as const;

/**
 * Minutes after midnight. Claude is asked for "22:30", but it might not keep to that,
 * so "22:30:00", "10:30 PM" and "10 p.m." are read too. Null for anything else.
 */
function minutes(clock: string): number | null {
  const match = /^(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*(?:([ap])\.?m\.?)?$/i.exec(clock.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const mins = Number(match[2] ?? 0);
  const half = match[3]?.toLowerCase();
  if (mins > 59) return null;
  if (half) {
    if (hours < 1 || hours > 12) return null;
    return ((hours % 12) + (half === "p" ? 12 : 0)) * 60 + mins;
  }
  // "9" alone could be morning or evening.
  if (match[2] === undefined || hours > 24) return null;
  return (hours * 60 + mins) % DAY;
}

export const canReadTime = (time: ClockTime) => minutes(time.from) !== null && minutes(time.to) !== null;

export interface TimeCheck {
  /** Minutes between the closest points of the two times. */
  gap: number;
  /** Minutes the wording allows. */
  allowance: number;
  conflict: boolean;
}

/** Compares two times. Midnight is treated as 90 minutes after 22:30, not 22.5 hours before. */
export function compareTimes(a: ClockTime, b: ClockTime): TimeCheck | null {
  const [a1, a2, b1, b2] = [minutes(a.from), minutes(a.to), minutes(b.from), minutes(b.to)];
  if (a1 === null || a2 === null || b1 === null || b2 === null) return null;

  // A range such as 23:00 to 01:00 runs past midnight.
  const aEnd = a2 < a1 ? a2 + DAY : a2;
  const bEnd = b2 < b1 ? b2 + DAY : b2;

  const gap = Math.min(
    ...[-DAY, 0, DAY].map((shift) => Math.max(0, b1 + shift - aEnd, a1 - (bEnd + shift))),
  );
  const allowance = ALLOWANCE[a.precision] + ALLOWANCE[b.precision];
  return { gap, allowance, conflict: gap > allowance };
}

export function describeMinutes(total: number): string {
  if (total < 120) return `${total} minutes`;
  const hours = total / 60;
  return `${Number.isInteger(hours) ? hours : hours.toFixed(1)} hours`;
}
