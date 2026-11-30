/**
 * Coloured code blocks, as in Discord (web markdown/plugins/codeTones.ts):
 * ```ansi colours text with ANSI codes (ESC[31m…); ```fix writes the block
 * in yellow (see CodeBlock).
 */

/** One run of text in an ANSI block, with its colours */
export interface AnsiRun {
  text: string;
  fg?: number;
  bg?: number;
  bold?: boolean;
  underline?: boolean;
}

// ESC [ codes m; also the "\u001b" a person pastes as text from a generator
const ANSI = /(?:\u001b|\\u001b|\\x1b|\\e)\[([0-9;]*)m/g;

/**
 * Cut ANSI text into runs. Only what Discord draws is kept: 0 resets, 1 is
 * bold, 4 underlines, 30–37 colour the text and 40–47 the background
 */
export function ansiRuns(text: string): AnsiRun[] {
  const runs: AnsiRun[] = [];
  let state: Omit<AnsiRun, "text"> = {};
  let at = 0;
  const push = (part: string) => {
    if (part) runs.push({ text: part, ...state });
  };
  for (const match of text.matchAll(ANSI)) {
    push(text.slice(at, match.index));
    at = match.index! + match[0].length;
    const codes = match[1] === "" ? [0] : match[1].split(";").map(Number);
    for (const code of codes) {
      if (code === 0) state = {};
      else if (code === 1) state = { ...state, bold: true };
      else if (code === 4) state = { ...state, underline: true };
      else if (code >= 30 && code <= 37) state = { ...state, fg: code };
      else if (code >= 40 && code <= 47) state = { ...state, bg: code };
    }
  }
  push(text.slice(at));
  return runs;
}
