import { compareTimes, describeMinutes, type TimeCheck } from "./time";
import type { ComparisonReading, Fact, FindingType } from "./types";

export interface Classification {
  type: FindingType;
  /** Set when both statements give a time that can be compared. */
  timeCheck: TimeCheck | null;
  reason: string;
}

/**
 * Decides the type of a pair that is about the same subject.
 *
 *   1. Can both be true?           -> false positive
 *   2. Does one deny the other?    -> direct
 *   3. Otherwise, it took a reasoning step -> inferential
 *
 * Where both statements give a time, the arithmetic decides, not Claude.
 */
export function classify(a: Fact, b: Fact, reading: ComparisonReading): Classification {
  const timeCheck =
    reading.times !== "not_compared" && a.time && b.time ? compareTimes(a.time, b.time) : null;

  if (timeCheck && a.time && b.time) {
    if (!timeCheck.conflict) {
      const apart = timeCheck.gap === 0 ? "The times overlap" : `The times are ${describeMinutes(timeCheck.gap)} apart`;
      return {
        type: "false_positive",
        timeCheck,
        reason: `${apart}, within the ${describeMinutes(timeCheck.allowance)} that this wording allows.`,
      };
    }
    if (reading.times === "same_event") {
      // One event can't happen at two times. Vague times need interpreting, firm ones don't.
      const bothFirm = a.time.precision !== "vague" && b.time.precision !== "vague";
      return { type: bothFirm ? "direct" : "inferential", timeCheck, reason: reading.reason };
    }
  }

  const type: FindingType =
    reading.relation === "can_both_be_true"
      ? "false_positive"
      : reading.relation === "denies"
        ? "direct"
        : "inferential";
  return { type, timeCheck, reason: reading.reason };
}
