/**
 * The program of a worker: what goes in front, and the pasted lines right below it
 */

/** AI answers come wrapped in ``` marks, and some programs in export words */
export function cleanCode(pasted: string): string {
  const fenced = /```[a-z]*[ \t]*\r?\n([\s\S]*?)```/i.exec(pasted);
  return (fenced ? fenced[1] : pasted).replace(/^([ \t]*)export\s+(default\s+)?(?=\S)/gm, '$1');
}

/** Lines of the worker before the first line of the pasted program */
export const countLinesBefore = (before: string) => before.split('\n').length;

export function toWorkerText(before: string, code: string): string {
  const after = ";__seat(typeof play === 'function' ? play : null);";
  // The count goes in front on the first line, so that the program can be told its own lines. A
  // comment on the last line of the program must not swallow what follows it.
  return `var __linesBefore=${countLinesBefore(before)};${before}\n${code}\n${after}`;
}

/** The line of the pasted program an error stack points at */
export function findLine(stack: string | undefined, linesBefore: number): number | null {
  for (const [, line] of (stack ?? '').matchAll(/blob:[^\s)]*?:(\d+):\d+/g)) {
    const own = toOwnLine(Number(line), linesBefore);
    if (own !== null) return own;
  }
  return null;
}

export const toOwnLine = (line: number | undefined, linesBefore: number): number | null =>
  line && line > linesBefore ? line - linesBefore : null;
