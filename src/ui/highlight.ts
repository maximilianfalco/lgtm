export type Segment = { kind: 'plain' | 'keyword' | 'string'; text: string };

const KEYWORDS =
  'import|export|from|type|const|let|var|async|await|function|return|if|else|for|of|in|new|class|extends|true|false|null|undefined|throw|try|catch';
const TOKEN = new RegExp(`(\`[^\`]*\`|"[^"]*"|'[^']*')|\\b(${KEYWORDS})\\b`, 'g');

/** Tiny highlighter for diff lines: strings and keywords only. */
export function highlight(line: string): Segment[] {
  const segments: Segment[] = [];
  let at = 0;
  for (const match of line.matchAll(TOKEN)) {
    if (match.index > at) segments.push({ kind: 'plain', text: line.slice(at, match.index) });
    segments.push({ kind: match[1] ? 'string' : 'keyword', text: match[0] });
    at = match.index + match[0].length;
  }
  if (at < line.length) segments.push({ kind: 'plain', text: line.slice(at) });
  return segments;
}
