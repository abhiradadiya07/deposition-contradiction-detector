"use client";

import { useEffect, useRef, useState } from "react";
import { SAMPLE_A, SAMPLE_B, SAMPLE_DATE_A, SAMPLE_DATE_B } from "@/lib/sample-text";
import type { Analysis, Progress, StreamEvent } from "@/lib/types";
import { Intake } from "./Intake";
import { Review } from "./Review";

type Screen = "transcripts" | "findings" | "finding";

/** What is in the boxes. An empty date is "". */
export interface DepositionInput {
  text: string;
  date: string;
}

const SAMPLE: [DepositionInput, DepositionInput] = [
  { text: SAMPLE_A, date: SAMPLE_DATE_A },
  { text: SAMPLE_B, date: SAMPLE_DATE_B },
];
const EMPTY: DepositionInput = { text: "", date: "" };

/** Reads the server's one-object-per-line reply as it arrives. */
async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<StreamEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let rest = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) return;
    const lines = (rest + decoder.decode(value, { stream: true })).split("\n");
    rest = lines.pop() ?? "";
    for (const line of lines) if (line) yield JSON.parse(line) as StreamEvent;
  }
}

export function App({ hasKey }: { hasKey: boolean }) {
  const [first, setFirst] = useState<DepositionInput>(SAMPLE[0]);
  const [second, setSecond] = useState<DepositionInput>(SAMPLE[1]);
  const [progress, setProgress] = useState<Progress | "starting" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [screen, setScreen] = useState<Screen>("transcripts");
  const request = useRef<AbortController | null>(null);

  // Each screen is a step in the browser's history, so the phone's back gesture
  // goes back one screen instead of leaving the app and losing the results.
  useEffect(() => {
    const onBack = (event: PopStateEvent) => setScreen((event.state as { screen?: Screen } | null)?.screen ?? "transcripts");
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, []);

  function go(next: Screen) {
    window.history.pushState({ screen: next }, "");
    setScreen(next);
  }

  async function analyse() {
    const controller = new AbortController();
    request.current = controller;
    setError(null);
    setProgress("starting");
    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ textA: first.text, dateA: first.date, textB: second.text, dateB: second.date }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        const reply = (await response.json().catch(() => null)) as { message?: string } | null;
        throw new Error(reply?.message ?? "The app's server had a problem. Try again.");
      }
      let finished = false;
      for await (const event of readEvents(response.body)) {
        if (event.kind === "progress") setProgress(event.progress);
        if (event.kind === "error") throw new Error(event.message);
        if (event.kind === "result") {
          finished = true;
          setAnalysis(event.analysis);
          go("findings");
          window.scrollTo(0, 0);
        }
      }
      if (!finished) throw new Error("The connection closed before the analysis finished. Try again.");
    } catch (problem) {
      if (!controller.signal.aborted) {
        setError(
          problem instanceof TypeError
            ? "Couldn't reach the app's server. Check that it's still running, then try again."
            : (problem as Error).message,
        );
      }
    } finally {
      if (request.current === controller) setProgress(null);
    }
  }

  if (analysis && screen !== "transcripts") {
    return (
      <Review
        analysis={analysis}
        reading={screen === "finding"}
        onRead={() => go("finding")}
        onBackToList={() => window.history.back()}
        onChangeTranscripts={() => {
          go("transcripts");
          window.scrollTo(0, 0);
        }}
      />
    );
  }

  return (
    <Intake
      first={first}
      second={second}
      onChange={(a, b) => {
        setFirst(a);
        setSecond(b);
      }}
      onSample={() => {
        setFirst(SAMPLE[0]);
        setSecond(SAMPLE[1]);
        setError(null);
      }}
      onClear={() => {
        setFirst(EMPTY);
        setSecond(EMPTY);
        setError(null);
      }}
      onAnalyse={analyse}
      onCancel={() => request.current?.abort()}
      progress={progress}
      error={error}
      hasKey={hasKey}
    />
  );
}
