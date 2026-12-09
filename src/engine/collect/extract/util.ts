export function collapse(s: string): string { return s.replace(/\s+/g, ' ').trim(); }

/** ~radius chars either side of [start,end) in text, whitespace-collapsed. */
export function contextAround(text: string, start: number, end: number, radius = 50): string {
  return collapse(text.slice(Math.max(0, start - radius), Math.min(text.length, end + radius)));
}

/** Split innerText into trimmed, non-empty lines with horizontal whitespace collapsed. */
export function toLines(text: string): string[] {
  return text.split(/\r?\n/).map((l) => l.replace(/[ \t   ]+/g, ' ').trim()).filter(Boolean);
}
