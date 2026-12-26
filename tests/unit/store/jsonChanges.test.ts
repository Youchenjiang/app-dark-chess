/**
 * Changes between plain values: nothing lost, and little room
 */

import { applyChanges, findChanges } from '../../../src/store/jsonChanges';

it.each<[unknown, unknown, number]>([
  [{ a: 1, b: [1, 2, 3] }, { a: 1, b: [1, 5, 3] }, 1],
  [{ a: 1 }, { a: 1 }, 0],
  [{ a: 1, b: 2 }, { b: 2, c: null }, 2],
  [{ a: [1, 2] }, { a: [1] }, 1],
  [{ a: { b: { c: 1 } } }, { a: { b: { c: 1, d: [] } } }, 1],
  [{ a: null }, { a: { b: 1 } }, 1],
  [{ a: [] }, { a: {} }, 1],
  [3, 'three', 1],
  [null, null, 0],
])('should lead from %j to %j', (before, after, count) => {
  const old = JSON.stringify(before);
  const changes = JSON.parse(JSON.stringify(findChanges(before, after)));
  expect(changes).toHaveLength(count);
  expect(applyChanges(before, changes)).toEqual(after);
  expect(JSON.stringify(before)).toBe(old);
});

it('should refuse a change that has no place', () => {
  expect(() => applyChanges({ a: 1 }, [[['a', 'b'], 2]])).toThrow();
});
