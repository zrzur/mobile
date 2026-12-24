/** Whether every word of the standing labels fits one bar's column (micro text, about 6.5 px a letter) */
export function standingLabelsFit(names: string[], column: number): boolean {
  const longest = Math.max(0, ...names.flatMap((name) => name.split(/\s+/).map((word) => word.length)));
  return longest * 6.5 <= column;
}
