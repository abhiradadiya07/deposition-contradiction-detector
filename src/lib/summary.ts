import { TYPE_INFO } from "./labels";
import type { Analysis, Finding } from "./types";

/** Plain text to paste into a memo or email. */
export function summaryText({ transcripts, findings, setAside }: Analysis): string {
  const [first, second] = transcripts;
  const question = (side: 0 | 1, number: number) =>
    transcripts[side].turns.find((turn) => turn.number === number)?.question ?? "";

  const describe = (finding: Finding, i: number) =>
    [
      `${i + 1}. ${TYPE_INFO[finding.type].name}${finding.score ? `, confidence ${finding.score.total}/100` : ""}`,
      `   ${first.label}, Q${finding.a.turn} (${question(0, finding.a.turn)}): "${finding.a.quote}"`,
      `   ${second.label}, Q${finding.b.turn} (${question(1, finding.b.turn)}): "${finding.b.quote}"`,
      `   ${finding.reason}`,
      finding.followUp && `   Ask next: ${finding.followUp}`,
    ]
      .filter(Boolean)
      .join("\n");

  return [
    `${first.witness ?? "Witness"}: ${first.label} and ${second.label}`,
    findings.length > 0 ? findings.map(describe).join("\n\n") : "No contradictions found.",
    setAside.length > 0 && `Set aside, not contradictions:\n\n${setAside.map(describe).join("\n\n")}`,
    "Possible contradictions for review. Check each against the full transcript.",
  ]
    .filter(Boolean)
    .join("\n\n");
}
