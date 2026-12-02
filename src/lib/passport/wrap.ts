/**
 * Greedy word wrap for canvas text (the keepsake card). `measure` returns a width (canvas
 * measureText in the browser, a stub in tests). Over-long lines end with an ellipsis.
 */
export function wrapLines(text: string, maxWidth: number, measure: (s: string) => number, maxLines = 2): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (!line || measure(candidate) <= maxWidth) line = candidate;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines.map((l) => fit(l, maxWidth, measure));
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = fit(`${kept[maxLines - 1]} ${lines.slice(maxLines).join(" ")}`, maxWidth, measure);
  return kept.map((l, i) => (i < maxLines - 1 ? fit(l, maxWidth, measure) : l));
}

function fit(line: string, maxWidth: number, measure: (s: string) => number): string {
  if (measure(line) <= maxWidth) return line;
  let cut = line;
  while (cut.length > 1 && measure(`${cut}…`) > maxWidth) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}
