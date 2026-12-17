import { formatDate } from "./dates";
import type { Deposition, Transcript, Turn } from "./types";

const QUESTION = /^(?:Q|QUESTION)\s*[.:)]?\s+(.*)$/;
const ANSWER = /^(?:A|ANSWER|THE WITNESS)\s*[.:)]\s*(.*)$|^A\s{2,}(.*)$/;
/** "MR. SMITH:", "THE COURT:", "BY MS. LEE:" */
const OTHER_SPEAKER = /^(?:BY\s+)?(?:(?:MR|MS|MRS|DR)\.?\s+[A-Z][A-Z'’-]+|THE (?:COURT|REPORTER|VIDEOGRAPHER|CLERK)(?: REPORTER)?)\s*:/;

/** Removes the line numbers and page numbers that court reporters print. */
function cleanLine(line: string): string {
  const text = line.trim();
  if (/^(?:page\s+)?\d+(?:\s+of\s+\d+)?$/i.test(text)) return "";
  return text.replace(/^\d{1,2}\s{2,}/, "").replace(/^\d{1,2}\s+(?=[QA][.:\s])/, "").trim();
}

/**
 * Splits a transcript into numbered questions and answers.
 * This is plain code so the numbering, which every citation uses, never varies.
 */
export function splitTranscript(text: string, date: string | null, unnamed: string): Transcript {
  const header: string[] = [];
  const turns: Turn[] = [];
  let part: "header" | "question" | "answer" | "aside" = "header";

  const append = (key: "question" | "answer" | "aside", value: string) => {
    const turn = turns.at(-1);
    if (turn && value) turn[key] = turn[key] ? `${turn[key]} ${value}` : value;
  };

  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    const line = cleanLine(raw);
    if (!line) continue;

    const question = QUESTION.exec(line);
    const answer = ANSWER.exec(line);

    if (question) {
      turns.push({ number: turns.length + 1, question: question[1]!.trim(), answer: "", aside: "" });
      part = "question";
    } else if (answer && turns.length > 0) {
      part = "answer";
      append(part, (answer[1] ?? answer[2] ?? "").trim());
    } else if (OTHER_SPEAKER.test(line) && turns.length > 0) {
      part = "aside";
      append(part, line);
    } else if (part === "header") {
      header.push(line);
    } else {
      append(part, line);
    }
  }

  const witness = /deposition of\s+([^\n—–,:(]+)/i.exec(header[0] ?? "")?.[1]?.trim() ?? null;

  return {
    date,
    label: date ? formatDate(date) : unnamed,
    witness,
    turns: turns.filter((turn) => turn.question || turn.answer),
  };
}

/**
 * Splits both transcripts and makes sure their short labels differ.
 * The dates are the ones the lawyer chose. They are never guessed from the text.
 */
export function splitPair(first: Deposition, second: Deposition): [Transcript, Transcript] {
  const a = splitTranscript(first.text, first.date, "Earlier deposition");
  const b = splitTranscript(second.text, second.date, "Later deposition");
  if (a.date && b.date && a.label === b.label) {
    a.label = formatDate(a.date, true);
    b.label = formatDate(b.date, true);
  }
  if (a.label === b.label) {
    a.label = `${a.label} (first)`;
    b.label = `${b.label} (second)`;
  }
  return [a, b];
}
