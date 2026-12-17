import { z } from "zod";

/**
 * What Claude is allowed to tell us.
 *
 * Everything here is a quote, a label from a fixed list, or a clock time.
 * There is no score, probability or severity field, so Claude has no way to
 * pass one through.
 */

const ClockTime = z.object({
  from: z.string().describe('Earliest time stated, 24-hour "HH:MM"'),
  to: z.string().describe('Latest time stated, 24-hour "HH:MM". Same as from if only one time is given'),
  precision: z
    .enum(["exact", "plain", "vague"])
    .describe('exact: "8:05". plain: "at 8". vague: "around 8", "maybe 8", "8 or so"'),
});

export const FactReading = z.object({
  turn: z.number().int().describe("Number of the question this comes from"),
  quote: z.string().describe("Copied exactly from the answer"),
  statement: z.string().describe("The fact in one plain sentence that makes sense on its own"),
  people: z.array(z.string()).describe("Names of people other than the witness"),
  places: z.array(z.string()),
  date: z.string().nullable().describe('Date the fact is about: "YYYY-MM-DD", or "MM-DD" if no year is given'),
  time: ClockTime.nullable(),
});

export const ComparisonReading = z.object({
  a: z.string().describe("Id of the first statement"),
  b: z.string().describe("Id of the second statement"),
  relation: z.enum(["denies", "cannot_both_be_true", "can_both_be_true"]),
  subject: z.enum(["same_point_same_time", "same_point_time_unclear", "linked_only"]),
  room: z.enum(["none", "little", "some"]),
  times: z.enum(["same_event", "different_events", "not_compared"]),
  hedgeA: z.string().nullable(),
  hedgeB: z.string().nullable(),
  reason: z.string(),
  followUp: z.string().nullable(),
});

export const MatchReading = z.object({
  a: z.string().describe("Id of a fact from the first deposition"),
  b: z.array(z.string()).describe("Ids of every related fact from the second deposition"),
});

export type MatchReading = z.infer<typeof MatchReading>;
export type FactReading = z.infer<typeof FactReading>;
export type ComparisonReading = z.infer<typeof ComparisonReading>;

/** One question and its answer. */
export interface Turn {
  number: number;
  question: string;
  answer: string;
  /** Objections and other talk between question and answer. Shown, never analysed. */
  aside: string;
}

/** What the lawyer gives for each side. */
export interface Deposition {
  text: string;
  /** The day it was taken, "YYYY-MM-DD". Null if the lawyer left it empty. */
  date: string | null;
}

export interface Transcript {
  date: string | null;
  /** Short name used throughout the screen, such as "March 2023". */
  label: string;
  witness: string | null;
  turns: Turn[];
}

/** A fact whose quote has been found in the transcript. */
export interface Fact extends FactReading {
  id: string;
  /** Where the quote sits in the answer. */
  start: number;
  end: number;
}

export type FindingType = "direct" | "inferential" | "false_positive";

export interface Factor {
  name: string;
  points: number;
  max: number;
  why: string;
}

export interface Score {
  total: number;
  factors: Factor[];
  /** True when the factors add up to more than the cap. */
  capped: boolean;
}

export interface Finding {
  id: string;
  type: FindingType;
  a: Fact;
  b: Fact;
  reason: string;
  followUp: string | null;
  /** False positives are not scored. */
  score: Score | null;
}

export interface Analysis {
  source: "live" | "saved";
  transcripts: [Transcript, Transcript];
  findings: Finding[];
  setAside: Finding[];
  stats: { facts: [number, number]; pairsCompared: number; quotesRejected: number };
  warnings: string[];
}

export type Progress =
  | { step: "reading"; done: number; total: number }
  | { step: "matching"; done: number; total: number }
  | { step: "comparing"; done: number; total: number };

/** What the server sends to the screen, one per line. */
export type StreamEvent =
  | { kind: "progress"; progress: Progress }
  | { kind: "result"; analysis: Analysis }
  | { kind: "error"; message: string };
