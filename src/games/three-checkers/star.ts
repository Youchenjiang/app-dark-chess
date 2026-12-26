/**
 * The star: a hexagon in the middle that everybody shares, with a corner at each of its six sides
 * Pure TypeScript - NO React dependencies
 *
 * Holes use cube coordinates (x + y + z = 0), where one step changes two of them by one.
 */

export interface Hole {
  index: number;
  x: number;
  y: number;
  z: number;
  /** Corner this hole belongs to alone, null in the middle of the board */
  corner: Corner | null;
}

/** Clockwise as drawn, from the corner nearest to whoever holds the phone */
export type Corner = 'bottom' | 'bottom-left' | 'top-left' | 'top' | 'top-right' | 'bottom-right';

export type PlayerCount = 2 | 3;

/** Written into saved games, so none of them ever changes its name or its shape */
export type Size = 'small' | 'six' | 'standard' | 'large';
export const SIZES: readonly Size[] = ['small', 'six', 'standard', 'large'];

interface Shape {
  /** The middle reaches this far along each axis; the points of the star reach twice as far */
  middle: number;
  /** Rows of pieces, counted from the point: four are ten pieces, three are six */
  rows: number;
  /** Moves in a game before it is stopped and counted, far more than one ever needs */
  movesPerPlayer: number;
}

const SHAPES: Record<Size, Shape> = {
  // The front row stands on the edge of the middle
  small: { middle: 3, rows: 4, movesPerPlayer: 100 },
  six: { middle: 3, rows: 3, movesPerPlayer: 100 },
  standard: { middle: 4, rows: 4, movesPerPlayer: 100 },
  // A free row lies between the pieces and the middle
  large: { middle: 5, rows: 4, movesPerPlayer: 150 },
};

export interface Side {
  home: Corner;
  goal: Corner;
  homeHoles: readonly number[];
  goalHoles: readonly number[];
  /** The hole at the very point of the goal */
  goalTip: number;
  /** For each hole, whether it is in the goal */
  isGoal: readonly boolean[];
  /**
   * For each hole, whether this player's pieces may end a move in it. Corners and goals of others
   * may be crossed, not used as a resting place.
   */
  isOpen: readonly boolean[];
}

export interface Star extends Shape {
  size: Size;
  piecesPerPlayer: number;
  /** Every hole, row by row from the top, left to right */
  holes: readonly Hole[];
  /** For each hole, its neighbour in each of the six directions; null past the edge */
  neighbours: readonly (readonly (number | null)[])[];
  /** Corners of each player, by number of players */
  sides: Record<PlayerCount, readonly Side[]>;
  /** Steps between two holes on an empty board */
  distance: (from: number, to: number) => number;
}

const STEPS = [
  [1, 0, -1],
  [0, 1, -1],
  [-1, 1, 0],
  [-1, 0, 1],
  [0, -1, 1],
  [1, -1, 0],
] as const;

/** Which axis a corner lies along, and at which end of it */
const AXES: Record<Corner, readonly ['x' | 'y' | 'z', 1 | -1]> = {
  bottom: ['y', 1],
  'bottom-left': ['x', -1],
  'top-left': ['z', 1],
  top: ['y', -1],
  'top-right': ['x', 1],
  'bottom-right': ['z', -1],
};
const CORNERS = Object.keys(AXES) as Corner[];

const OPPOSITE: Record<Corner, Corner> = {
  bottom: 'top',
  'bottom-left': 'top-right',
  'top-left': 'bottom-right',
  top: 'bottom',
  'top-right': 'bottom-left',
  'bottom-right': 'top-left',
};

/** Where each player starts, clockwise. Three sit at every other corner, so each goal is free. */
const HOMES: Record<PlayerCount, readonly Corner[]> = {
  2: ['bottom', 'top'],
  3: ['bottom', 'top-left', 'top-right'],
};

function createStar(size: Size): Star {
  const shape = SHAPES[size];
  const { middle, rows } = shape;
  const tip = middle * 2;

  const holes: Hole[] = [];
  for (let y = -tip; y <= tip; y++) {
    for (let x = -tip; x <= tip; x++) {
      const place = { x, y, z: -x - y };
      // Two big triangles, one pointing each way, make the star
      const isInUpper = Math.min(place.x, place.y, place.z) >= -middle;
      const isInLower = Math.max(place.x, place.y, place.z) <= middle;
      if (isInUpper || isInLower) {
        const corner = CORNERS.find(c => place[AXES[c][0]] * AXES[c][1] > middle) ?? null;
        holes.push({ index: holes.length, ...place, corner });
      }
    }
  }

  const indexByPlace = new Map(holes.map(({ x, y, index }) => [`${x},${y}`, index]));
  const neighbours = holes.map(({ x, y }) =>
    STEPS.map(([dx, dy]) => indexByPlace.get(`${x + dx},${y + dy}`) ?? null)
  );
  const distance = (from: number, to: number) => {
    const [a, b] = [holes[from], holes[to]];
    return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.z - b.z));
  };

  const describeSides = (homes: readonly Corner[]): Side[] =>
    homes.map(home =>
      describeSide(
        home,
        homes.map(other => OPPOSITE[other])
      )
    );
  const describeSide = (home: Corner, goals: Corner[]): Side => {
    const tipOf = (corner: Corner) => {
      const [axis, end] = AXES[corner];
      return holes.find(hole => hole[axis] === end * tip)!.index;
    };
    const rowsFrom = (point: number) =>
      holes.filter(({ index }) => distance(index, point) < rows).map(({ index }) => index);
    const goal = OPPOSITE[home];
    const goalTip = tipOf(goal);
    const homeHoles = rowsFrom(tipOf(home));
    const goalHoles = rowsFrom(goalTip);
    const goalsOfOthers = goals
      .filter(other => other !== goal)
      .map(other => rowsFrom(tipOf(other)));
    const isOpen = holes.map(({ index, corner }) => {
      if (corner !== null) return corner === home || corner === goal;
      const isOwn = homeHoles.includes(index) || goalHoles.includes(index);
      return isOwn || !goalsOfOthers.some(other => other.includes(index));
    });
    const isGoal = holes.map(({ index }) => goalHoles.includes(index));
    return { home, goal, homeHoles, goalHoles, goalTip, isGoal, isOpen };
  };

  return {
    ...shape,
    size,
    piecesPerPlayer: (rows * (rows + 1)) / 2,
    holes,
    neighbours,
    sides: { 2: describeSides(HOMES[2]), 3: describeSides(HOMES[3]) },
    distance,
  };
}

const stars: Partial<Record<Size, Star>> = {};

/** The star of a size, worked out once */
export const getStar = (size: Size): Star => (stars[size] ??= createStar(size));
