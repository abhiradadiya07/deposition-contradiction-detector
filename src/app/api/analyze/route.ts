import { createClaudeReader, explainError, hasKey } from "@/lib/claude";
import { readDate } from "@/lib/dates";
import { analyze, type Reader } from "@/lib/pipeline";
import { isSampleCase, savedReader } from "@/lib/sample";
import type { StreamEvent } from "@/lib/types";

/** About 400 pages. Beyond this, cost and waiting time need a proper job queue. */
const MAX_CHARACTERS = 800_000;

const refuse = (message: string, status: number) => Response.json({ message }, { status });

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const { textA, textB, dateA, dateB } = (body ?? {}) as Record<string, unknown>;
  if (typeof textA !== "string" || typeof textB !== "string" || !textA.trim() || !textB.trim()) {
    return refuse("Add both transcripts first.", 400);
  }
  if (textA.length > MAX_CHARACTERS || textB.length > MAX_CHARACTERS) {
    return refuse("Each transcript can be up to 800,000 characters, or about 400 pages.", 413);
  }

  let reader: Reader;
  if (hasKey()) {
    reader = createClaudeReader(request.signal);
  } else if (isSampleCase(textA, textB)) {
    reader = savedReader;
  } else {
    return refuse(
      "Analysing your own transcripts needs a Claude API key. Add ANTHROPIC_API_KEY to .env.local and restart the app. The sample case works without one.",
      503,
    );
  }

  // One JSON object per line, so the screen can show progress during a long analysis.
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: StreamEvent) => {
        if (!request.signal.aborted) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      try {
        const analysis = await analyze(
          { text: textA, date: readDate(dateA) },
          { text: textB, date: readDate(dateB) },
          reader,
          (progress) => send({ kind: "progress", progress }),
        );
        send({ kind: "result", analysis });
      } catch (error) {
        // Log the kind of failure only. Testimony must not end up in logs.
        console.error("Analysis failed:", error instanceof Error ? error.name : "unknown error");
        send({ kind: "error", message: explainError(error) });
      }
      if (!request.signal.aborted) controller.close();
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
