import type { Classification } from "./classify";
import { locateQuote } from "./quotes";
import { describeMinutes } from "./time";
import type { ComparisonReading, Fact, Factor, Score } from "./types";

/**
 * The confidence score: how sure we are that this is a real conflict.
 * It does not measure how important the conflict is.
 *
 * These tables are the only source of points in the app.
 */
export const POINTS = {
  subject: { same_point_same_time: 30, same_point_time_unclear: 20, linked_only: 10 },
  room: { none: 40, little: 30, some: 20 },
  wording: { bothFirm: 30, oneHedged: 20, bothHedged: 10 },
} as const;

/** An automated reading is never certain. */
export const MAX_SCORE = 95;

/** From this gap up, two times leave no room for both to be true. */
export const CLEAR_GAP_MINUTES = 120;

const SUBJECT_WHY = {
  same_point_same_time: "Both are about the same point at the same time.",
  same_point_time_unclear: "Both are about the same point, but at least one doesn't say when.",
  linked_only: "They are connected only by a person or place.",
} as const;

const ROOM_WHY = {
  none: "If one is true, the other can't be.",
  little: "Both could be true only with an unlikely explanation.",
  some: "There is a plausible way for both to be true.",
} as const;

/** The hedge, but only if those words are really in the quote. */
function checkedHedge(hedge: string | null, fact: Fact): string | null {
  return hedge && locateQuote(hedge, fact.quote) ? hedge : null;
}

export function scoreFinding(
  a: Fact,
  b: Fact,
  reading: ComparisonReading,
  { timeCheck }: Classification,
  labels: [string, string],
): Score {
  const subject: Factor = {
    name: "Same subject",
    points: POINTS.subject[reading.subject],
    max: 30,
    why: SUBJECT_WHY[reading.subject],
  };

  const roomLevel = timeCheck
    ? timeCheck.gap >= CLEAR_GAP_MINUTES
      ? "none"
      : "little"
    : reading.room;
  const room: Factor = {
    name: "Room for both to be true",
    points: POINTS.room[roomLevel],
    max: 40,
    why: timeCheck
      ? `The closest times are ${describeMinutes(timeCheck.gap)} apart. The wording allows ${describeMinutes(timeCheck.allowance)}.`
      : ROOM_WHY[roomLevel],
  };

  // For times, vague wording is what counts. Otherwise it's a hedge on the point in conflict.
  const words = [checkedHedge(reading.hedgeA, a), checkedHedge(reading.hedgeB, b)] as const;
  const hedged = timeCheck
    ? ([a.time?.precision === "vague", b.time?.precision === "vague"] as const)
    : ([words[0] !== null, words[1] !== null] as const);
  const notes = labels
    .map((label, i) => (hedged[i] ? (words[i] ? `${label} says “${words[i]}”` : `${label} is vague`) : null))
    .filter((note) => note !== null);

  const wording: Factor = {
    name: "Firm wording",
    points:
      notes.length === 0
        ? POINTS.wording.bothFirm
        : notes.length === 1
          ? POINTS.wording.oneHedged
          : POINTS.wording.bothHedged,
    max: 30,
    why: notes.length === 0 ? "Neither is hedged on this point." : `${notes.join(", and ")}.`,
  };

  const factors = [subject, room, wording];
  const sum = factors.reduce((total, factor) => total + factor.points, 0);
  return { total: Math.min(sum, MAX_SCORE), factors, capped: sum > MAX_SCORE };
}
