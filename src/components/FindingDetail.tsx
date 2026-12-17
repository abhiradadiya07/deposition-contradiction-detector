import { MAX_SCORE } from "@/lib/score";
import { TYPE_INFO } from "@/lib/labels";
import type { Fact, Finding, Score, Transcript } from "@/lib/types";
import { ScoringGuide } from "./ScoringGuide";

interface Props {
  finding: Finding;
  transcripts: [Transcript, Transcript];
  onShowInTranscript: (side: "a" | "b") => void;
}

export function FindingDetail({ finding, transcripts, onShowInTranscript }: Props) {
  const info = TYPE_INFO[finding.type];
  return (
    <article className={`detail type-${finding.type}`}>
      <header className="detail-head">
        <p className="detail-type">
          <b>{info.name}</b> {info.one}
        </p>
        <h2 id="finding-title" tabIndex={-1}>
          {finding.reason}
        </h2>
        {finding.score && (
          <p className="detail-score">
            <span>Confidence</span>
            <b>{finding.score.total}</b>
          </p>
        )}
      </header>

      <div className="versus">
        <Statement fact={finding.a} transcript={transcripts[0]} onShow={() => onShowInTranscript("a")} />
        <Statement fact={finding.b} transcript={transcripts[1]} onShow={() => onShowInTranscript("b")} />
      </div>

      {finding.followUp && (
        <section className="ask">
          <h3>Ask next</h3>
          <p>{finding.followUp}</p>
        </section>
      )}

      {finding.score && <Breakdown score={finding.score} />}
    </article>
  );
}

function Statement({ fact, transcript, onShow }: { fact: Fact; transcript: Transcript; onShow: () => void }) {
  const turn = transcript.turns.find(({ number }) => number === fact.turn);
  return (
    <figure className="statement">
      <figcaption>
        <b>{transcript.label}</b>
        <span>{turn?.question}</span>
      </figcaption>
      <blockquote>
        <span>“{fact.quote}”</span>
      </blockquote>
      <button className="link" onClick={onShow} aria-label={`Show question ${fact.turn} in the ${transcript.label} transcript`}>
        Question {fact.turn} in transcript
      </button>
    </figure>
  );
}

/** Each column is as wide as the points it can give, so the filled length is the score. */
function Breakdown({ score }: { score: Score }) {
  return (
    <section className="breakdown">
      <h3>Why {score.total}?</h3>
      <ul style={{ "--columns": score.factors.map(({ max }) => `${max}fr`).join(" ") } as React.CSSProperties}>
        {score.factors.map((factor) => (
          <li key={factor.name}>
            <div className="bar" aria-hidden="true">
              <span style={{ width: `${(factor.points / factor.max) * 100}%` }} />
            </div>
            <p className="factor-line">
              <span>{factor.name}</span>
              <b>
                {factor.points} of {factor.max}
              </b>
            </p>
            <p className="factor-why">{factor.why}</p>
          </li>
        ))}
      </ul>
      {score.capped && <p className="factor-why">Scores stop at {MAX_SCORE}, because an automated reading is never certain.</p>}
      <ScoringGuide />
    </section>
  );
}
