/**
 * The difference between two plain JSON values, so that a whole game takes little room
 */

/** Where something changed and what it is now; without a value it is gone */
export type Change = [path: (string | number)[], value?: unknown];

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Lists that grow or shrink are written again as a whole */
const canCompare = (before: unknown, after: unknown): boolean =>
  (isObject(before) && isObject(after)) ||
  (Array.isArray(before) && Array.isArray(after) && before.length === after.length);

export function findChanges(before: unknown, after: unknown, path: Change[0] = []): Change[] {
  if (Object.is(before, after)) return [];
  if (!canCompare(before, after)) return [[path, after]];
  const [old, now] = [before as Record<string, unknown>, after as Record<string, unknown>];
  const gone = Object.keys(old).filter(key => !(key in now));
  return [
    ...gone.map((key): Change => [[...path, key]]),
    ...Object.keys(now).flatMap(key =>
      key in old
        ? findChanges(old[key], now[key], [...path, key])
        : [[[...path, key], now[key]] as Change]
    ),
  ];
}

function change(value: unknown, path: Change[0], [, now]: Change, isGone: boolean): unknown {
  if (path.length === 0) return now;
  if (typeof value !== 'object' || value === null) throw new Error('A change without its place');
  const copy = (Array.isArray(value) ? [...value] : { ...value }) as Record<string, unknown>;
  const [key, ...rest] = path;
  if (isGone && rest.length === 0) delete copy[key];
  else copy[key] = change(copy[key], rest, [path, now], isGone);
  return copy;
}

export const applyChanges = (before: unknown, changes: Change[]): unknown =>
  changes.reduce((value, item) => change(value, item[0], item, item.length === 1), before);
