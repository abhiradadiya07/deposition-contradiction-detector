/** Makes curly quotes, dashes and spacing comparable without changing meaning. */
function normalise(text: string): { text: string; positions: number[] } {
  let out = "";
  const positions: number[] = [];
  for (let i = 0; i < text.length; i++) {
    let char = text[i]!;
    if (/\s/.test(char)) {
      if (out === "" || out.endsWith(" ")) continue;
      char = " ";
    }
    char = char.replace(/[‘’]/, "'").replace(/[“”]/, '"').replace(/[–—]/, "-").toLowerCase();
    out += char;
    positions.push(i);
  }
  return { text: out, positions };
}

/**
 * Finds a quote in an answer and returns where it sits, or null.
 * A quote that can't be found is never shown to the lawyer.
 */
export function locateQuote(quote: string, answer: string): { start: number; end: number } | null {
  const needle = normalise(quote).text.trim();
  if (!needle) return null;
  const haystack = normalise(answer);
  const at = haystack.text.indexOf(needle);
  if (at < 0) return null;
  return {
    start: haystack.positions[at]!,
    end: haystack.positions[at + needle.length - 1]! + 1,
  };
}
