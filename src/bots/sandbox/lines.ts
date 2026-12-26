/**
 * The program of a worker: what goes in front, and the pasted lines right below it
 */

/** Lines of the worker before the first line of the pasted program */
const LINES_BEFORE = 1;

/** AI answers come wrapped in ``` marks, and some programs in export words */
export function cleanCode(pasted: string): string {
  const fenced = /```[a-z]*[ \t]*\r?\n([\s\S]*?)```/i.exec(pasted);
  return (fenced ? fenced[1] : pasted).replace(/^([ \t]*)export\s+(default\s+)?(?=\S)/gm, '$1');
}

export function toWorkerText(before: string, code: string): string {
  const after = ";__seat(typeof play === 'function' ? play : null);";
  // A comment on the last line must not swallow what follows it
  return `${before.replace(/\n/g, ' ')}\n${code}\n${after}`;
}

/** The line of the pasted program an error stack points at */
export function findLine(stack: string | undefined): number | null {
  for (const [, line] of (stack ?? '').matchAll(/blob:[^\s)]*?:(\d+):\d+/g)) {
    const own = Number(line) - LINES_BEFORE;
    if (own > 0) return own;
  }
  return null;
}

export const toOwnLine = (line: number | undefined): number | null =>
  line && line > LINES_BEFORE ? line - LINES_BEFORE : null;
