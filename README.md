# Deposition Contradiction Detector

Compares two depositions from the same witness and shows a lawyer where the story changed.

## Start the app

You need [Node.js](https://nodejs.org) 20.9 or newer.

1. Download or clone this repository and open a terminal in its folder.
2. Run:

   ```bash
   npm start
   ```

3. Open the address it prints, usually `http://localhost:3000`.

It installs and builds the app each time, so the first start takes longest. If port 3000 is busy, run `npm start -- -p 3001`.

**The sample case works without an API key.** To read your own transcripts with Claude:

1. Create a file named `.env.local` in this folder with one line:

   ```
   ANTHROPIC_API_KEY=your-key
   ```

2. Stop the app with Ctrl+C and run `npm start` again.

Git ignores `.env.local`, so the key stays on your computer. The app uses Claude Opus 5.5. To use another model, add a line with `ANTHROPIC_MODEL=`.

## Use it

1. Paste each transcript or open a `.txt` file. Questions start with `Q:` and answers with `A:`.
2. Choose the date each deposition was taken.
3. Select **Find contradictions**.
4. Open a finding to see both quotes, a question to ask next, the reasons for its score and the full transcripts.

It works on a phone too: the findings are one screen, and each finding opens on its own.

## What it finds

| Type | Meaning | Example | Where it appears |
|---|---|---|---|
| **Direct** | One statement denies the other | "I was at home all evening" / "I went out briefly" | First |
| **Inferential** | Each is fine alone, but they clash when put together | Asleep by 10:30 / asleep at midnight | Second |
| **False positive** | Looks like a conflict, but both can be true | Never at the warehouse / drove through that area | Set aside and collapsed, with a reason |

## Our approach

**Claude understands the language. Code checks the quotes, decides the type and gives the points.**

| Step | Done by | File in `src/lib` |
|---|---|---|
| 1. Split the text into numbered questions and answers | Code | `transcript.ts` |
| 2. List the facts the witness states, each with an exact quote | Claude | `claude.ts` |
| 3. Drop any fact whose quote isn't in the transcript | Code | `quotes.ts` |
| 4. Choose which facts to compare | Every pair up to 400, above that Claude | `pipeline.ts`, `claude.ts` |
| 5. Describe how each pair relates, using fixed labels | Claude | `claude.ts` |
| 6. Decide the type, comparing clock times by arithmetic | Code | `classify.ts`, `time.ts` |
| 7. Score it, and merge repeats that come from the same two answers | Code | `score.ts`, `pipeline.ts` |

`pipeline.ts` runs these in order. Long transcripts are read 25 questions at a time, with the previous 4 sent along so that "that night" still makes sense.

### Confidence

Confidence is how sure the app is that two statements really conflict. It doesn't measure how important the conflict is.

| Factor | Points |
|---|---|
| Same subject | 30 same point and time, 20 if unclear when, 10 if only linked |
| Room for both to be true | 40 none, 30 little, 20 some. For conflicting times: 40 from 2 hours apart, otherwise 30 |
| Firm wording | 30 both firm, 20 one hedged, 10 both hedged |

Example: "I was at home all evening" / "**I think** I went out briefly" scores 30 + 40 + 20 = **90**. It loses 10 points for "I think".

Claude is never asked for a number. It returns labels and quotes, and a hedge counts only if those words are in the quote. The labels are still Claude's judgment, so a wrong label gives a wrong score. That is why every score shows its reasons.

## Assumptions

**About the transcripts**
- Both depositions are from the same witness. The app warns if the names differ.
- The text is in English, with questions and answers marked `Q:` and `A:`. Common court reporter formatting, such as line numbers and `THE WITNESS:`, is handled.
- The lawyer chooses the dates. They are never taken from the text. Without a date, the app says "Earlier deposition" and "Later deposition".
- Objections and other people's remarks are shown but not analysed.
- A fact doesn't need a date or time. Many don't have one, such as "I'd never heard of him".

**About what counts as a conflict**
- Not remembering something isn't denying it.
- A place and the area around it are different places.
- Spoken times are imprecise, so each gets some leeway: 5 minutes for "8:05", 15 for "at 8" and 30 for "around 8". "Around 9" and "around 10" are therefore not a conflict. If a time can't be read, it isn't compared, and the app says which question to check.
- Two vague times that still conflict are inferential, and two firm ones are direct.
- If two statements fit together only because the witness did something people normally can't or mustn't do, the lawyer should see them. An example is driving without ever having had a license.

**About the result**
- A missed conflict is worse than one extra comparison, so small cases compare every pair.
- No score goes above 95, because an automated reading is never certain.
- The points are reasoned starting values. They haven't been calibrated against cases labelled by lawyers.
- The app says that two statements conflict. It never says which one is true.

## Approaches we considered but didn't use

| Approach | Why not |
|---|---|
| **One prompt that does everything**, as in the original app | The severity was the model's own guess, nothing checked the quotes, and false positives sat in the same list as real contradictions. |
| **Asking the model for numbers and weighting them in code** | The arithmetic is ours, but the score still comes from the model. Labels with fixed points can be explained. |
| **Matching facts in code**, by shared words, people and times | We built this first. It missed conflicts that share no words, such as "never had a driver's license" / "drove to the store", and skipped 54 of the sample's 99 pairs. |
| **Matching with embeddings** | They measure whether two statements are about the same topic, not whether they conflict, so Claude would still have to compare. They might rank "home all evening" / "waved in the parking lot" too low, though we didn't test this. They also need a second service or a model download. They could be added later beside Claude, only to add pairs. |
| **Comparing two timelines** of the witness's day | Easy to read, and it shows gaps in the evening. But many facts have no time, such as "I'd never heard of him", and would still need another method. It could be added later as a second view, because each fact already stores its date, time, place and people. |
| **Reading the deposition date from the text** | Headings vary, and a wrong guess would mislabel every quote. The lawyer knows the date. |

## What we changed, kept and left out

**Changed**
- The API key stays on the server and never reaches the browser.
- One prompt became small steps with checks between them.
- The chips became a list of findings, with both quotes side by side and the transcripts below.
- Failures are explained in plain words, and a half-finished analysis is never shown as complete.

**Kept**
- The sample transcripts, the three types and the one-click flow.

**Left out**
- Accounts, a database, PDF and Word files, and page and line citations. Each is useful, but none makes the findings more reliable.

## Limits

- **The prompts have been tested on a small set so far.** They were tried on Google's Gemini models, on 15 pairs of statements written for testing. Running the same test on Claude, then on real cases, is the next step. Gemini 3.5 Flash labelled 14 correctly and 3.6 Flash 13. The misses were about clock times, which the code decides by arithmetic. One prompt had been reworded after an earlier run got a pair wrong, so this isn't an independent test.
- The full sample was only completed on the smaller Flash-Lite models. They found the main conflicts, but one run showed a wrong quote and listed a conflict twice.
- The quote check proves the words are in the transcript. It can't prove they are the best words for that fact, so read both quotes before relying on a finding.
- The sample case comes with a saved reading written by hand, so it works with no setup. The app says so on screen.
- A conflict is missed if Claude doesn't list one of the facts, or doesn't pick the pair in a long case.
- Each transcript can be up to 800,000 characters, or about 400 pages.
