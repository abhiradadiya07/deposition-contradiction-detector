import { classify } from "./classify";
import { locateQuote } from "./quotes";
import { scoreFinding } from "./score";
import { canReadTime } from "./time";
import { splitPair } from "./transcript";
import type { Analysis, ComparisonReading, Deposition, Fact, FactReading, Finding, MatchReading, Progress, Transcript, Turn } from "./types";

/** Everything that needs an understanding of language. The rest is code. */
export interface Reader {
  source: Analysis["source"];
  readFacts(transcript: Transcript, turns: Turn[], context: Turn[]): Promise<FactReading[]>;
  /** Picks related facts. Only used when there are too many to compare every pair. */
  match(factsA: Fact[], allFactsB: Fact[]): Promise<MatchReading[]>;
  compare(pairs: [Fact, Fact][], transcripts: [Transcript, Transcript]): Promise<ComparisonReading[]>;
}

/** A problem the user can do something about. The message is shown as is. */
export class UserError extends Error {}

const TURNS_PER_BATCH = 25;
/** Earlier questions sent along so "that night" can be understood. */
const CONTEXT_TURNS = 4;
const PAIRS_PER_BATCH = 20;
/** Up to this many pairs, every pair is compared, so matching can't miss one. */
const COMPARE_ALL_UP_TO = 400;
const FACTS_PER_MATCH = 40;
const PARALLEL_CALLS = 4;

function chunk<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));
}

/** Runs a few jobs at a time and keeps results in order. Starts no new jobs after a failure. */
async function inParallel<T, R>(items: T[], run: (item: T) => Promise<R>, onDone: () => void): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      try {
        results[index] = await run(items[index]!);
      } catch (error) {
        next = items.length;
        throw error;
      }
      onDone();
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL_CALLS, items.length) }, worker));
  return results;
}

/** Keeps only facts whose quote is really in the answer it was credited to. */
export function checkFacts(readings: FactReading[], transcript: Transcript, prefix: string) {
  const facts: Fact[] = [];
  let rejected = 0;
  /** Questions whose clock time came back in a form we can't read. */
  const unreadTimes = new Set<number>();
  for (const reading of readings) {
    const turn = transcript.turns.find(({ number }) => number === reading.turn);
    const place = turn && locateQuote(reading.quote, turn.answer);
    if (!turn || !place) {
      rejected++;
      continue;
    }
    // Show the transcript's own characters, never Claude's copy of them.
    const quote = turn.answer.slice(place.start, place.end);
    const time = reading.time && canReadTime(reading.time) ? reading.time : null;
    if (reading.time && !time) unreadTimes.add(turn.number);
    facts.push({ ...reading, ...place, quote, time, id: `${prefix}${facts.length + 1}` });
  }
  return { facts, rejected, unreadTimes: [...unreadTimes] };
}

/**
 * Decides which facts get compared.
 *
 * Matching is Claude's job, not a keyword search. "Never had a driver's license"
 * and "drove to the store" share no words, so only meaning connects them.
 */
async function choosePairs(
  factsA: Fact[],
  factsB: Fact[],
  reader: Reader,
  onProgress: (progress: Progress) => void,
): Promise<[Fact, Fact][]> {
  if (factsA.length * factsB.length <= COMPARE_ALL_UP_TO) {
    return factsA.flatMap((a) => factsB.map((b): [Fact, Fact] => [a, b]));
  }

  const groups = chunk(factsA, FACTS_PER_MATCH);
  let done = 0;
  onProgress({ step: "matching", done, total: groups.length });
  const matches = await inParallel(
    groups,
    (group) => reader.match(group, factsB),
    () => onProgress({ step: "matching", done: ++done, total: groups.length }),
  );

  const byIdA = new Map(factsA.map((fact) => [fact.id, fact]));
  const byIdB = new Map(factsB.map((fact) => [fact.id, fact]));
  const pairs = new Map<string, [Fact, Fact]>();
  for (const match of matches.flat()) {
    for (const idB of match.b) {
      const a = byIdA.get(match.a);
      const b = byIdB.get(idB);
      if (a && b) pairs.set(`${a.id}|${b.id}`, [a, b]);
    }
  }
  return [...pairs.values()];
}

/** Strongest first. */
const TYPE_ORDER = { direct: 0, inferential: 1, false_positive: 2 } as const;

export function buildFindings(
  pairs: [Fact, Fact][],
  readings: ComparisonReading[],
  labels: [string, string],
): Finding[] {
  const asked = new Map(pairs.map((pair) => [`${pair[0].id}|${pair[1].id}`, pair]));
  const found: Finding[] = [];

  for (const reading of readings) {
    const id = `${reading.a}|${reading.b}`;
    const pair = asked.get(id);
    if (!pair) continue; // A pair we never asked about.
    const [a, b] = pair;
    const result = classify(a, b, reading);
    const finding: Finding = {
      id,
      type: result.type,
      a,
      b,
      reason: result.reason,
      followUp: result.type === "false_positive" ? null : reading.followUp,
      score: result.type === "false_positive" ? null : scoreFinding(a, b, reading, result, labels),
    };
    found.push(finding);
  }

  found.sort(
    (x, y) =>
      TYPE_ORDER[x.type] - TYPE_ORDER[y.type] ||
      (y.score?.total ?? 0) - (x.score?.total ?? 0) ||
      x.a.turn - y.a.turn,
  );
  return found.filter((finding, i) => !found.slice(0, i).some((stronger) => isRepeat(finding, stronger)));
}

/**
 * One answer often holds several facts, so the same conflict can come back more than once:
 * "I was alone" against "Tom saw me", and again against "we waved". It's a repeat when both
 * come from the same two answers and share words on either side. The lawyer sees the stronger one.
 */
function isRepeat(x: Finding, y: Finding): boolean {
  const shareWords = (f: Fact, g: Fact) => f.start < g.end && g.start < f.end;
  return x.a.turn === y.a.turn && x.b.turn === y.b.turn && (shareWords(x.a, y.a) || shareWords(x.b, y.b));
}

export async function analyze(
  first: Deposition,
  second: Deposition,
  reader: Reader,
  onProgress: (progress: Progress) => void = () => {},
): Promise<Analysis> {
  const transcripts = splitPair(first, second);
  for (const transcript of transcripts) {
    if (!transcript.turns.some((turn) => turn.answer)) {
      throw new UserError(
        `No questions and answers were found in “${transcript.label}”. Each question should start on a new line with “Q:” and each answer with “A:”.`,
      );
    }
  }

  const jobs = transcripts.flatMap((transcript, side) =>
    chunk(transcript.turns, TURNS_PER_BATCH).map((turns, i) => ({
      side,
      transcript,
      turns,
      context: transcript.turns.slice(Math.max(0, i * TURNS_PER_BATCH - CONTEXT_TURNS), i * TURNS_PER_BATCH),
    })),
  );
  let done = 0;
  onProgress({ step: "reading", done, total: jobs.length });
  const batches = await inParallel(
    jobs,
    (job) => reader.readFacts(job.transcript, job.turns, job.context),
    () => onProgress({ step: "reading", done: ++done, total: jobs.length }),
  );
  const readingsFor = (side: number) => batches.filter((_, i) => jobs[i]!.side === side).flat();
  const a = checkFacts(readingsFor(0), transcripts[0], "A");
  const b = checkFacts(readingsFor(1), transcripts[1], "B");

  const pairs = await choosePairs(a.facts, b.facts, reader, onProgress);
  const pairBatches = chunk(pairs, PAIRS_PER_BATCH);
  done = 0;
  onProgress({ step: "comparing", done, total: pairBatches.length });
  const readings = await inParallel(
    pairBatches,
    (batch) => reader.compare(batch, transcripts),
    () => onProgress({ step: "comparing", done: ++done, total: pairBatches.length }),
  );

  const all = buildFindings(pairs, readings.flat(), [transcripts[0].label, transcripts[1].label]);

  const [{ witness: witnessA }, { witness: witnessB }] = transcripts;
  const warnings: string[] = [];
  if (witnessA && witnessB && witnessA.toLowerCase() !== witnessB.toLowerCase()) {
    warnings.push(
      `These look like different witnesses: ${witnessA} and ${witnessB}. This tool compares one witness with their own earlier testimony.`,
    );
  }

  for (const [side, { unreadTimes }] of [a, b].entries()) {
    if (unreadTimes.length === 0) continue;
    warnings.push(
      `A clock time in “${transcripts[side]!.label}” couldn’t be read, so it wasn’t compared. Check ${unreadTimes.length === 1 ? "question" : "questions"} ${unreadTimes.join(", ")} yourself.`,
    );
  }

  return {
    source: reader.source,
    transcripts,
    findings: all.filter((finding) => finding.type !== "false_positive"),
    setAside: all.filter((finding) => finding.type === "false_positive"),
    stats: {
      facts: [a.facts.length, b.facts.length],
      pairsCompared: pairs.length,
      quotesRejected: a.rejected + b.rejected,
    },
    warnings,
  };
}
