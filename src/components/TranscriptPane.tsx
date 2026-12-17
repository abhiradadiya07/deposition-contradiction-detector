import { useEffect, useRef, type ReactNode } from "react";
import type { Fact, Finding, Transcript, Turn } from "@/lib/types";

interface Props {
  transcript: Transcript;
  side: "a" | "b";
  findings: Finding[];
  selected: Finding | null;
  /** Where there is room for only one transcript, this is the one shown. */
  current: boolean;
}

export function TranscriptPane({ transcript, side, findings, selected, current }: Props) {
  const pane = useRef<HTMLDivElement>(null);
  const selectedFact = selected?.[side] ?? null;

  // Bring the selected quote into view by scrolling this pane only, never the whole page.
  useEffect(() => {
    const box = pane.current;
    const mark = box?.querySelector("mark.is-selected");
    if (!box || !mark || box.scrollHeight <= box.clientHeight) return;
    const offset = mark.getBoundingClientRect().top - box.getBoundingClientRect().top;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    box.scrollTo({ top: box.scrollTop + offset - box.clientHeight / 3, behavior: calm ? "auto" : "smooth" });
  }, [selectedFact?.id]);

  return (
    <section className={`transcript transcript-${side} ${current ? "is-current" : ""}`} aria-label={`${transcript.label} transcript`}>
      <h3>{transcript.label}</h3>
      <div className="transcript-scroll" ref={pane} tabIndex={0}>
        {transcript.turns.map((turn) => (
          <div className={`turn ${selectedFact?.turn === turn.number ? "is-selected" : ""}`} key={turn.number}>
            <span className="turn-number">{turn.number}</span>
            <div>
              <p className="question">{turn.question}</p>
              {turn.aside && <p className="aside">{turn.aside}</p>}
              <p className="answer">
                {highlight(
                  turn,
                  findings.map((finding) => finding[side]),
                  selectedFact,
                  selected?.type,
                )}
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Marks quoted words. Quotes can overlap, so the answer is cut at every edge. */
function highlight(turn: Turn, facts: Fact[], selected: Fact | null, type: Finding["type"] | undefined): ReactNode {
  const here = facts.filter((fact) => fact.turn === turn.number);
  const chosen = selected?.turn === turn.number ? selected : null;
  const edges = [...new Set([0, turn.answer.length, ...[...here, ...(chosen ? [chosen] : [])].flatMap((f) => [f.start, f.end])])];
  edges.sort((x, y) => x - y);

  return edges.slice(0, -1).map((start, i) => {
    const text = turn.answer.slice(start, edges[i + 1]);
    const covers = (fact: Fact) => fact.start <= start && start < fact.end;
    if (chosen && covers(chosen)) {
      return (
        <mark key={start} className={`is-selected type-${type}`}>
          {text}
        </mark>
      );
    }
    return here.some(covers) ? <mark key={start}>{text}</mark> : text;
  });
}
