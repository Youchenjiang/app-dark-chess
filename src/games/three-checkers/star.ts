/**
 * The star: 121 holes in a six-pointed star, with a corner of ten holes at each point
 * Pure TypeScript - NO React dependencies
 *
 * Holes use cube coordinates (x + y + z = 0), where one step changes two of them by one.
 */

export interface Hole {
  index: number;
  x: number;
  y: number;
  z: number;
  /** Corner this hole belongs to, null in the middle of the board */
  corner: Corner | null;
}

/** Clockwise as drawn, from the corner nearest to whoever holds the phone */
export type Corner = 'bottom' | 'bottom-left' | 'top-left' | 'top' | 'top-right' | 'bottom-right';

/** The middle reaches this far along each axis; corners go beyond it */
const MIDDLE = 4;
const TIP = 8;
export const PIECES_PER_PLAYER = 10;

const STEPS = [
  [1, 0, -1],
  [0, 1, -1],
  [-1, 1, 0],
  [-1, 0, 1],
  [0, -1, 1],
  [1, -1, 0],
] as const;

function cornerAt(x: number, y: number, z: number): Corner | null {
  if (y > MIDDLE) return 'bottom';
  if (x < -MIDDLE) return 'bottom-left';
  if (z > MIDDLE) return 'top-left';
  if (y < -MIDDLE) return 'top';
  if (x > MIDDLE) return 'top-right';
  if (z < -MIDDLE) return 'bottom-right';
  return null;
}

/** Every hole, row by row from the top, left to right */
export const HOLES: readonly Hole[] = (() => {
  const holes: Hole[] = [];
  for (let y = -TIP; y <= TIP; y++) {
    for (let x = -TIP; x <= TIP; x++) {
      const z = -x - y;
      // Two big triangles, one pointing each way, make the star
      const isInUpper = Math.min(x, y, z) >= -MIDDLE;
      const isInLower = Math.max(x, y, z) <= MIDDLE;
      if (isInUpper || isInLower) {
        holes.push({ index: holes.length, x, y, z, corner: cornerAt(x, y, z) });
      }
    }
  }
  return holes;
})();

const indexByPlace = new Map(HOLES.map(({ x, y, index }) => [`${x},${y}`, index]));

/** For each hole, its neighbour in each of the six directions; null past the edge */
export const NEIGHBOURS: readonly (readonly (number | null)[])[] = HOLES.map(({ x, y }) =>
  STEPS.map(([dx, dy]) => indexByPlace.get(`${x + dx},${y + dy}`) ?? null)
);

/** Steps between two holes on an empty board */
export function distance(from: number, to: number): number {
  const a = HOLES[from];
  const b = HOLES[to];
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.z - b.z));
}

const OPPOSITE: Record<Corner, Corner> = {
  bottom: 'top',
  'bottom-left': 'top-right',
  'top-left': 'bottom-right',
  top: 'bottom',
  'top-right': 'bottom-left',
  'bottom-right': 'top-left',
};

export type PlayerCount = 2 | 3;

/** Where each player starts, clockwise. Three players sit at every other corner, so each goal is empty. */
const HOMES: Record<PlayerCount, readonly Corner[]> = {
  2: ['bottom', 'top'],
  3: ['bottom', 'top-left', 'top-right'],
};

export interface Side {
  home: Corner;
  goal: Corner;
  homeHoles: readonly number[];
  goalHoles: readonly number[];
  /** The hole at the very point of the goal */
  goalTip: number;
}

const holesOf = (corner: Corner) => HOLES.filter(h => h.corner === corner).map(h => h.index);

function describeSide(home: Corner): Side {
  const goal = OPPOSITE[home];
  const goalHoles = holesOf(goal);
  const goalTip = goalHoles.find(i => NEIGHBOURS[i].filter(n => n !== null).length === 2)!;
  return { home, goal, homeHoles: holesOf(home), goalHoles, goalTip };
}

/** Corners of each player, by number of players */
export const SIDES: Record<PlayerCount, readonly Side[]> = {
  2: HOMES[2].map(describeSide),
  3: HOMES[3].map(describeSide),
};
