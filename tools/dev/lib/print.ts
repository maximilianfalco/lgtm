import { stripVTControlCharacters } from 'node:util';
import pc from 'picocolors';

export const ok = (text: string) => pc.green(`✔ ${text}`);
export const bad = (text: string) => pc.red(`✖ ${text}`);
export const warn = (text: string) => pc.yellow(`! ${text}`);
export const dim = (text: string) => pc.dim(text);
export const mark = (pass: boolean) => (pass ? ok('pass') : bad('fail'));

// Colors add hidden codes, so widths are measured on the plain text.
const width = (text: string) => stripVTControlCharacters(text).length;

/** Formats rows as aligned columns under a bold header. */
export function formatTable(headers: string[], rows: string[][]) {
  const widths = headers.map((header, i) => Math.max(header.length, ...rows.map(row => width(row[i] ?? ''))));
  const line = (cells: string[]) =>
    cells
      .map((cell, i) => cell + ' '.repeat(Math.max(0, widths[i] - width(cell))))
      .join('  ')
      .trimEnd();
  return [pc.bold(line(headers)), ...rows.map(line)].join('\n');
}

export const verdict = (failed: number, what: string) =>
  `\n${failed ? bad(`${failed} ${what} failed`) : ok(`every ${what.replace(/s$/, '')} passed`)}`;
