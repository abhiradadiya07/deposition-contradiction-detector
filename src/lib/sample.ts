import type { Reader } from "./pipeline";
import { SAMPLE_A, SAMPLE_B } from "./sample-text";
import type { ComparisonReading, FactReading, Transcript } from "./types";

/**
 * A saved reading of the sample case, so the app can be tried without an API key.
 *
 * It was written by hand and replaces only Claude's part.
 * Splitting, quote checks, types and scores all run live on top of it.
 */

type Extra = Partial<Pick<FactReading, "people" | "places" | "date" | "time">>;

const fact = (
  turn: number,
  quote: string,
  statement: string,
  extra: Extra = {},
): FactReading => ({ turn, quote, statement, people: [], places: [], date: null, time: null, ...extra });

const NOV_3 = "11-03";

const FACTS_A: FactReading[] = [
  fact(1, "I was at home all evening.", "The witness did not leave home that evening.", { date: NOV_3, places: ["home"] }),
  fact(1, "I ordered pizza around 7pm and watched TV.", "The witness ordered pizza and watched TV.", { date: NOV_3, time: { from: "19:00", to: "19:00", precision: "vague" } }),
  fact(2, "No, I was alone.", "The witness was alone and spoke to nobody.", { date: NOV_3 }),
  fact(2, "My wife was visiting her sister in Portland.", "The witness's wife was in Portland.", { date: NOV_3, people: ["wife"], places: ["Portland"] }),
  fact(3, "Around 10, maybe 10:30.", "The witness went to sleep between 10:00 and 10:30 PM.", { date: NOV_3, time: { from: "22:00", to: "22:30", precision: "vague" } }),
  fact(3, "I had work the next morning.", "The witness had work the next morning.", { date: "11-04" }),
  fact(4, "No, never.", "The witness has never been to the Hargrove Street warehouse.", { places: ["Hargrove Street warehouse"] }),
  fact(4, "I don't even know where that is.", "The witness does not know where the Hargrove Street warehouse is.", { places: ["Hargrove Street warehouse"] }),
  fact(5, "I did at the time, yes. I sold it in January.", "The witness owned a grey Honda Civic then and sold it in January."),
  fact(6, "No.", "The witness had not met Daniel Cho before November 3rd.", { people: ["Daniel Cho"] }),
  fact(6, "I'd never heard of him before this whole thing started.", "The witness had never heard of Daniel Cho.", { people: ["Daniel Cho"] }),
];

const FACTS_B: FactReading[] = [
  fact(1, "I was home.", "The witness was home that evening.", { date: NOV_3, places: ["home"] }),
  fact(1, "I think I went out briefly to get some groceries, maybe around 7:30, but came right back.", "The witness left home briefly for groceries.", { date: NOV_3, time: { from: "19:30", to: "19:30", precision: "vague" } }),
  fact(2, "I might have done both.", "The witness may have ordered pizza and bought groceries.", { date: NOV_3 }),
  fact(3, "My neighbor, Tom, might have seen me. We waved or something in the parking lot.", "The witness was in the parking lot and may have waved at a neighbor, Tom.", { date: NOV_3, people: ["Tom"], places: ["parking lot"] }),
  fact(4, "It was late. Midnight maybe.", "The witness went to sleep around midnight.", { date: NOV_3, time: { from: "00:00", to: "00:00", precision: "vague" } }),
  fact(4, "I had trouble sleeping.", "The witness had trouble sleeping.", { date: NOV_3 }),
  fact(5, "I've driven through that part of town.", "The witness has driven through the Hargrove Street area.", { places: ["Hargrove Street"] }),
  fact(6, "I knew of him. We had mutual friends.", "The witness knew of Daniel Cho through mutual friends.", { people: ["Daniel Cho"] }),
  fact(6, "I don't think I'd met him face to face.", "The witness had probably not met Daniel Cho in person.", { people: ["Daniel Cho"] }),
];

const COMPARISONS: ComparisonReading[] = [
  {
    a: "A1", b: "B2", relation: "denies", subject: "same_point_same_time", room: "none", times: "not_compared",
    hedgeA: null, hedgeB: "I think",
    reason: "{In A} the witness was home all evening. {In B} they went out for groceries.",
    followUp: "{In A} you said you were home all evening. Did you leave home at any point that night?",
  },
  {
    a: "A11", b: "B8", relation: "denies", subject: "same_point_time_unclear", room: "none", times: "not_compared",
    hedgeA: null, hedgeB: null,
    reason: "{In A} the witness had never heard of Daniel Cho. {In B} they knew of him through mutual friends.",
    followUp: "When did you first hear of Daniel Cho, and from whom?",
  },
  {
    a: "A5", b: "B5", relation: "cannot_both_be_true", subject: "same_point_same_time", room: "little", times: "same_event",
    hedgeA: "Around", hedgeB: "maybe",
    reason: "Bedtime moved from about 10:30 PM to about midnight, which leaves more of the evening unaccounted for.",
    followUp: "What were you doing between 10:30 PM and midnight?",
  },
  {
    a: "A1", b: "B4", relation: "cannot_both_be_true", subject: "same_point_same_time", room: "some", times: "not_compared",
    hedgeA: null, hedgeB: "might have",
    reason: "Being in the parking lot suggests the witness left home, unless it is their own building's lot.",
    followUp: "Which parking lot was this, and what were you doing there?",
  },
  {
    a: "A2", b: "B3", relation: "can_both_be_true", subject: "same_point_same_time", room: "some", times: "not_compared",
    hedgeA: null, hedgeB: "might have",
    reason: "The witness might have done both, so pizza and groceries fit together.",
    followUp: null,
  },
  {
    a: "A3", b: "B4", relation: "can_both_be_true", subject: "same_point_same_time", room: "some", times: "not_compared",
    hedgeA: null, hedgeB: "might have",
    reason: "Waving at a neighbor isn't speaking to anyone.",
    followUp: null,
  },
  {
    a: "A7", b: "B7", relation: "can_both_be_true", subject: "linked_only", room: "some", times: "not_compared",
    hedgeA: null, hedgeB: null,
    reason: "The warehouse and the area around it are different places. Note that the earlier answer also says, “I don't even know where that is.”",
    followUp: null,
  },
  {
    a: "A10", b: "B9", relation: "can_both_be_true", subject: "same_point_time_unclear", room: "some", times: "not_compared",
    hedgeA: null, hedgeB: "I don't think",
    reason: "Both say they had not met. The later answer is only less certain.",
    followUp: null,
  },
];

/** The saved wording follows the dates on screen, whatever the lawyer picks. */
function withDates(text: string, [a, b]: [Transcript, Transcript]): string {
  return text
    .replaceAll("{In A}", a.date ? `In ${a.label}` : "In the earlier deposition")
    .replaceAll("{In B}", b.date ? `In ${b.label}` : "In the later deposition");
}

const tidy = (text: string) => text.replace(/\r\n?/g, "\n").trim();

/** The saved reading belongs to this exact text. It must never be used for anything else. */
export function isSampleCase(textA: string, textB: string): boolean {
  return tidy(textA) === tidy(SAMPLE_A) && tidy(textB) === tidy(SAMPLE_B);
}

export const savedReader: Reader = {
  source: "saved",
  readFacts: async (_transcript, turns, _context) => {
    const isFirst = turns.some((turn) => turn.question.startsWith("Where were you"));
    return isFirst ? FACTS_A : FACTS_B;
  },
  // The sample is small enough that every pair is compared.
  match: async () => [],
  compare: async (pairs, transcripts) => {
    const ids = new Set(pairs.map(([a, b]) => `${a.id}|${b.id}`));
    return COMPARISONS.filter(({ a, b }) => ids.has(`${a}|${b}`)).map((comparison) => ({
      ...comparison,
      reason: withDates(comparison.reason, transcripts),
      followUp: comparison.followUp && withDates(comparison.followUp, transcripts),
    }));
  },
};
