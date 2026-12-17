import { useEffect, useRef, useState } from "react";
import { TYPE_INFO } from "@/lib/labels";
import { summaryText } from "@/lib/summary";
import type { Analysis, Finding, FindingType } from "@/lib/types";
import { FindingDetail } from "./FindingDetail";
import { TranscriptPane } from "./TranscriptPane";

interface Props {
  analysis: Analysis;
  /** On a phone the list and the finding are separate screens. On a wide screen both always show. */
  reading: boolean;
  onRead: () => void;
  onBackToList: () => void;
  onChangeTranscripts: () => void;
}

/** Must match the width in globals.css where the list and the finding sit side by side. */
const ONE_SCREEN_AT_A_TIME = "(max-width: 899px)";

export function Review({ analysis, reading, onRead, onBackToList, onChangeTranscripts }: Props) {
  const { transcripts, findings, setAside, stats } = analysis;
  const [first, second] = transcripts;
  const [selectedId, setSelectedId] = useState<string | null>(findings[0]?.id ?? null);
  const [showSetAside, setShowSetAside] = useState(false);
  const [side, setSide] = useState<"a" | "b">("a");
  const heading = useRef<HTMLHeadingElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const listScroll = useRef(0);

  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  const selected = [...findings, ...setAside].find((finding) => finding.id === selectedId) ?? null;

  function select(finding: Finding) {
    setSelectedId(finding.id);
    setSide("a");
    if (window.matchMedia(ONE_SCREEN_AT_A_TIME).matches && !reading) {
      listScroll.current = window.scrollY;
      onRead();
    }
  }

  // A newly opened finding starts at its top. Going back returns to the same place in the list.
  const wasReading = useRef(reading);
  useEffect(() => {
    if (reading) {
      window.scrollTo(0, 0);
      document.getElementById("finding-title")?.focus({ preventScroll: true });
    } else if (wasReading.current) {
      window.scrollTo(0, listScroll.current);
      document.querySelector<HTMLElement>(".item[aria-current]")?.focus({ preventScroll: true });
    }
    wasReading.current = reading;
    stage.current?.scrollTo(0, 0);
  }, [reading, selectedId]);

  function showInTranscript(target: "a" | "b") {
    setSide(target);
    // Wait for the chosen transcript to be on screen before scrolling to its quote.
    requestAnimationFrame(() => {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      document
        .querySelector(`.transcript-${target} mark.is-selected`)
        ?.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
    });
  }

  const item = (finding: Finding) => (
    <li key={finding.id}>
      <button
        className={`item type-${finding.type}`}
        aria-current={finding.id === selectedId || undefined}
        onClick={() => select(finding)}
      >
        <span className="item-reason">{finding.reason}</span>
        {finding.score && (
          <span className="item-score">
            <span className="hidden">Confidence </span>
            {finding.score.total}
          </span>
        )}
      </button>
    </li>
  );

  const group = (type: FindingType) => {
    const items = findings.filter((finding) => finding.type === type);
    if (items.length === 0) return null;
    return (
      <section className={`group type-${type}`}>
        <h2>
          <b>{TYPE_INFO[type].name}</b> {items.length}
        </h2>
        <p>{TYPE_INFO[type].meaning}</p>
        <ul>{items.map(item)}</ul>
      </section>
    );
  };

  const neighbours = selected?.type === "false_positive" ? setAside : findings;
  const position = selected ? neighbours.indexOf(selected) : -1;
  const step = (by: number) => {
    const next = neighbours[position + by];
    if (next) select(next);
  };

  return (
    <div className={`review ${reading ? "is-reading" : ""}`}>
      <header className="review-head">
        <div>
          <h1 ref={heading} tabIndex={-1}>
            {first.witness ?? "Witness"}
          </h1>
          <p>
            {first.label} compared with {second.label}
          </p>
        </div>
        <div className="review-actions">
          <CopyButton text={() => summaryText(analysis)} />
          <button className="button" onClick={onChangeTranscripts}>
            Change transcripts
          </button>
        </div>
      </header>

      <nav className="reading-bar" aria-label="Findings">
        <button className="back" onClick={onBackToList}>
          <Arrow /> All findings
        </button>
        <span>
          {position + 1} of {neighbours.length}
        </span>
        <button className="step" onClick={() => step(-1)} disabled={position <= 0} aria-label="Previous finding">
          <Arrow />
        </button>
        <button
          className="step is-next"
          onClick={() => step(1)}
          disabled={position >= neighbours.length - 1}
          aria-label="Next finding"
        >
          <Arrow />
        </button>
      </nav>

      <div className="review-body">
        <div className="list">
          {analysis.warnings.map((warning) => (
            <p className="notice notice-warning" key={warning}>
              {warning}
            </p>
          ))}

          {findings.length === 0 && (
            <div className="none-found">
              <h2>No contradictions found</h2>
              <p>
                {stats.pairsCompared === 0
                  ? "The two depositions don’t seem to cover the same subjects, so there was nothing to compare."
                  : `${stats.pairsCompared} pairs of statements were compared. That doesn’t guarantee there are none, so check any point that matters to your case.`}
              </p>
            </div>
          )}

          {group("direct")}
          {group("inferential")}

          {setAside.length > 0 && (
            <section className="group type-false_positive">
              <h2>
                <button className="disclosure" aria-expanded={showSetAside} onClick={() => setShowSetAside(!showSetAside)}>
                  <b>{TYPE_INFO.false_positive.name}</b> {setAside.length}
                  <span>{showSetAside ? "Hide" : "Show"}</span>
                </button>
              </h2>
              <p>{TYPE_INFO.false_positive.meaning}</p>
              {showSetAside && <ul>{setAside.map(item)}</ul>}
            </section>
          )}

          <footer className="list-foot">
            {analysis.source === "saved" && (
              <p>
                <b>Sample case.</b> No API key is set, so the facts come from a saved reading written by hand. The quote
                checks, types and scores are worked out live.
              </p>
            )}
            <p>
              {stats.facts[0] + stats.facts[1]} statements read, {stats.pairsCompared} pairs compared.
              {stats.quotesRejected > 0 &&
                ` ${stats.quotesRejected} ${stats.quotesRejected === 1 ? "quote was" : "quotes were"} dropped because the words weren’t in the transcript.`}{" "}
              These are points to review, not proof that the witness was dishonest.
            </p>
          </footer>
        </div>

        <main className="stage" ref={stage}>
          {selected && <FindingDetail finding={selected} transcripts={transcripts} onShowInTranscript={showInTranscript} />}

          <section className="transcripts" aria-label="Full transcripts">
            <div className="tabs" role="group" aria-label="Choose a transcript">
              {(["a", "b"] as const).map((name, i) => (
                <button key={name} aria-pressed={side === name} onClick={() => setSide(name)}>
                  {transcripts[i]?.label}
                </button>
              ))}
            </div>
            <TranscriptPane transcript={first} side="a" findings={findings} selected={selected} current={side === "a"} />
            <TranscriptPane transcript={second} side="b" findings={findings} selected={selected} current={side === "b"} />
          </section>
        </main>
      </div>
    </div>
  );
}

const Arrow = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12.5 4.5 7 10l5.5 5.5" />
  </svg>
);

function CopyButton({ text }: { text: () => string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 2500);
    return () => clearTimeout(timer);
  }, [state]);

  async function copy() {
    try {
      // The clipboard is missing when the app is opened over plain http from another device.
      await navigator.clipboard.writeText(text());
      setState("copied");
    } catch {
      setState("failed");
    }
  }

  return (
    <button className="button" aria-live="polite" onClick={copy}>
      {state === "copied" ? "Copied" : state === "failed" ? "Couldn’t copy" : "Copy summary"}
    </button>
  );
}
