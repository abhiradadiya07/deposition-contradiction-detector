import { useId, useMemo, useState } from "react";
import { isSampleCase } from "@/lib/sample";
import { splitTranscript } from "@/lib/transcript";
import { readDate } from "@/lib/dates";
import type { Progress } from "@/lib/types";
import type { DepositionInput } from "./App";

interface Props {
  first: DepositionInput;
  second: DepositionInput;
  onChange: (first: DepositionInput, second: DepositionInput) => void;
  onSample: () => void;
  onClear: () => void;
  onAnalyse: () => void;
  onCancel: () => void;
  progress: Progress | "starting" | null;
  error: string | null;
  /** Without an API key, only the sample case can be analysed. */
  hasKey: boolean;
}

export function Intake(props: Props) {
  const { first, second, onChange, progress, error, hasKey } = props;
  const busy = progress !== null;
  const isSample = isSampleCase(first.text, second.text);
  const needsKey = !hasKey && !isSample;
  const empty = !first.text.trim() || !second.text.trim();
  const [dateA, dateB] = [readDate(first.date), readDate(second.date)];
  const wrongOrder = dateA !== null && dateB !== null && dateA > dateB;

  return (
    <main className="intake">
      <header className="intake-head">
        <h1>Where did the story change?</h1>
        <p>
          Add two depositions from the same witness. You’ll see the statements that conflict, side by side, with the
          reason and a confidence score you can check.
        </p>
      </header>

      <div className="intake-grid">
        <TranscriptInput title="Earlier deposition" value={first} onChange={(value) => onChange(value, second)} disabled={busy} />
        <TranscriptInput title="Later deposition" value={second} onChange={(value) => onChange(first, value)} disabled={busy} />
      </div>

      {wrongOrder && !busy && (
        <div className="notice notice-warning notice-action">
          <p>The earlier deposition has the later date.</p>
          <button className="button" onClick={() => onChange(second, first)}>
            Swap the two
          </button>
        </div>
      )}

      {error && (
        <div className="notice notice-error" role="alert">
          <strong>The analysis didn’t finish.</strong> {error}
        </div>
      )}

      {busy ? (
        <ProgressPanel progress={progress} onCancel={props.onCancel} />
      ) : (
        <div className="intake-actions">
          <button className="button button-main" onClick={props.onAnalyse} disabled={empty || needsKey}>
            Find contradictions
          </button>
          {!isSample && (
            <button className="button" onClick={props.onSample}>
              Use the sample case
            </button>
          )}
          {(first.text || second.text) && (
            <button className="button button-quiet" onClick={props.onClear}>
              Clear both
            </button>
          )}
        </div>
      )}

      <p className="fine-print">
        {hasKey
          ? "Transcripts are sent to Anthropic’s Claude to be read. This app doesn’t store them."
          : needsKey
            ? "Analysing your own transcripts needs a Claude API key. Add ANTHROPIC_API_KEY to .env.local and restart the app."
            : "This is a sample case. No API key is set, so it uses a saved reading and nothing is sent anywhere."}
      </p>
    </main>
  );
}

interface InputProps {
  title: string;
  value: DepositionInput;
  onChange: (value: DepositionInput) => void;
  disabled: boolean;
}

function TranscriptInput({ title, value, onChange, disabled }: InputProps) {
  const { text, date } = value;
  const id = useId();
  const [fileProblem, setFileProblem] = useState<string | null>(null);
  const transcript = useMemo(() => splitTranscript(text, null, title), [text, title]);
  const questions = transcript.turns.filter((turn) => turn.answer).length;

  // A date chosen for the old transcript would be wrong for a new one.
  const replaceText = (next: string) => onChange({ text: next, date: text.trim() ? "" : date });

  async function readFile(file: File | undefined) {
    if (!file) return;
    const content = await file.text();
    // Word and PDF files are not plain text, and reading them as text gives nonsense.
    if (content.includes("\u0000") || content.startsWith("%PDF") || content.startsWith("PK")) {
      setFileProblem(`${file.name} isn’t a plain text file. Save it as .txt, or paste the text.`);
      return;
    }
    setFileProblem(null);
    replaceText(content);
  }

  const problem =
    fileProblem ??
    (text.trim() && questions === 0
      ? "No questions and answers found. Start questions with “Q:” and answers with “A:”."
      : null);
  const found = text.trim()
    ? [
        transcript.witness,
        `${questions} ${questions === 1 ? "answer" : "answers"}`,
      ].filter((detail) => typeof detail === "string")
    : [];

  return (
    <section className="input">
      <div className="input-head">
        <label htmlFor={id}>{title}</label>
        <label className={`file ${disabled ? "is-disabled" : ""}`}>
          Open text file
          <input
            type="file"
            accept=".txt,text/plain"
            disabled={disabled}
            onChange={(event) => {
              void readFile(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </label>
      </div>
      <div className="input-date">
        <label htmlFor={`${id}-date`}>Date taken</label>
        <input
          id={`${id}-date`}
          type="date"
          min="1900-01-01"
          max="2099-12-31"
          value={date}
          disabled={disabled}
          onChange={(event) => onChange({ text, date: event.target.value })}
        />
      </div>
      <textarea
        id={id}
        value={text}
        disabled={disabled}
        onChange={(event) => {
          setFileProblem(null);
          onChange({ text: event.target.value, date });
        }}
        onPaste={(event) => {
          const { selectionStart, selectionEnd } = event.currentTarget;
          if (!text.trim() || selectionStart > 0 || selectionEnd < text.length) return;
          // Pasting over everything is a new transcript.
          event.preventDefault();
          setFileProblem(null);
          replaceText(event.clipboardData.getData("text/plain"));
        }}
        spellCheck={false}
        placeholder={"Deposition of Jane Roe\n\nQ: Where were you that evening?\nA: I was at home."}
      />
      {problem ? (
        <p className="input-foot is-problem">{problem}</p>
      ) : (
        <p className="input-foot">
          {found.length === 0 ? "Paste a transcript or open a text file." : found.map((detail) => <span key={detail}>{detail}</span>)}
        </p>
      )}
    </section>
  );
}

function ProgressPanel({ progress, onCancel }: { progress: Progress | "starting"; onCancel: () => void }) {
  const steps = [
    ["reading", "Finding what the witness stated"],
    ["matching", "Finding related statements"],
    ["comparing", "Comparing them"],
  ] as const;
  const current = progress === "starting" ? 0 : steps.findIndex(([step]) => step === progress.step);
  const count = progress !== "starting" && progress.total > 1 ? ` (${progress.done} of ${progress.total} parts)` : "";
  return (
    <div className="progress" role="status">
      <ol>
        {steps.map(([step, name], i) => (
          <li key={step} className={i < current ? "is-done" : i === current ? "is-active" : ""}>
            {name}
            {i === current && count}
          </li>
        ))}
      </ol>
      <button className="button" onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}
