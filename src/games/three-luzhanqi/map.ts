/**
 * The board for three armies: which points exist, and how pieces get from one to another.
 *
 * Each side has the usual army chess ground of 6 rows by 5. Rows count from the front, columns
 * from the left as its own player sees them, and the sides sit clockwise, so the right edge of
 * one side leads to the left edge of the next. Turning the board by one side changes nothing.
 */

export const SIDES = 3;
export const ROWS = 6;
export const COLS = 5;
export const GROUND = ROWS * COLS;
/** Three crossings in the middle, one in front of each side */
export const CENTRE = SIDES * GROUND;
export const NODES = CENTRE + SIDES;

const nextSide = (side: number) => (side + 1) % SIDES;
export const nodeAt = (side: number, row: number, col: number) => side * GROUND + row * COLS + col;

export interface Place {
  /** Whose ground it is; for a crossing, whose front it lies before */
  side: number;
  /** -1 for a crossing in the middle */
  row: number;
  col: number;
}

export function placeOf(node: number): Place {
  if (node >= CENTRE) return { side: node - CENTRE, row: -1, col: 2 };
  const spot = node % GROUND;
  return { side: Math.floor(node / GROUND), row: Math.floor(spot / COLS), col: spot % COLS };
}

/** 行營: nothing standing here can be attacked */
const CAMP_SPOTS = [6, 8, 12, 16, 18];
/** 大本營: nothing standing here can move again */
const BASE_SPOTS = [26, 28];

export const isCamp = (node: number) => node < CENTRE && CAMP_SPOTS.includes(node % GROUND);
export const isBase = (node: number) => node < CENTRE && BASE_SPOTS.includes(node % GROUND);

/** Where an army is set up, front row first: everywhere on its ground except the camps */
export const SLOT_SPOTS = Array.from({ length: GROUND }, (_, spot) => spot).filter(
  spot => !CAMP_SPOTS.includes(spot)
);
export const ARMY_SIZE = SLOT_SPOTS.length;
export const slotRow = (slot: number) => Math.floor(SLOT_SPOTS[slot] / COLS);
export const isBaseSlot = (slot: number) => BASE_SPOTS.includes(SLOT_SPOTS[slot]);

/** Railways. Any piece can go along one as far as it is clear, bends in the line included. */
export const RAILWAYS: number[][] = Array.from({ length: SIDES }, (_, side) => {
  const next = nextSide(side);
  const across = [0, 1, 2, 3, 4];
  return [
    across.map(col => nodeAt(side, 0, col)),
    across.map(col => nodeAt(side, 4, col)),
    // Up the right edge, around the corner and down the left edge of the next side
    [
      ...[4, 3, 2, 1, 0].map(row => nodeAt(side, row, 4)),
      ...across.map(row => nodeAt(next, row, 0)),
    ],
    // Straight on from the middle of the front, bearing towards the next side
    [nodeAt(side, 0, 2), CENTRE + side, CENTRE + next, nodeAt(next, 0, 2)],
  ];
}).flat();

/** Pairs of points joined by a road, one step apart */
export const ROADS: [number, number][] = [];
for (let side = 0; side < SIDES; side++) {
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const node = nodeAt(side, row, col);
      const isEdge = col === 0 || col === COLS - 1;
      if (col < COLS - 1 && row !== 0 && row !== 4) ROADS.push([node, node + 1]);
      if (row < ROWS - 1 && (!isEdge || row === 4)) ROADS.push([node, node + COLS]);
      // Camps are also reached on the diagonal
      if (isCamp(node)) {
        for (const step of [-COLS - 1, -COLS + 1, COLS - 1, COLS + 1]) {
          const other = node + step;
          if (!isCamp(other) || other > node) ROADS.push([node, other]);
        }
      }
    }
  }
}

const listFor = () => Array.from({ length: NODES }, () => [] as number[]);

/** One step by road */
export const ROAD_STEPS: number[][] = listFor();
ROADS.forEach(([a, b]) => {
  ROAD_STEPS[a].push(b);
  ROAD_STEPS[b].push(a);
});

/** One step by rail, whatever the direction: how a sapper sees the railways */
export const RAIL_STEPS: number[][] = listFor();
/** Every way to leave a point by rail without changing lines, nearest point first */
export const RAIL_RUNS: number[][][] = Array.from({ length: NODES }, () => []);
RAILWAYS.forEach(line =>
  line.forEach((node, i) => {
    for (const run of [line.slice(i + 1), line.slice(0, i).reverse()]) {
      if (run.length === 0) continue;
      RAIL_RUNS[node].push(run);
      if (!RAIL_STEPS[node].includes(run[0])) RAIL_STEPS[node].push(run[0]);
    }
  })
);

/** Both headquarters of a side */
export const basesOf = (side: number) => BASE_SPOTS.map(spot => side * GROUND + spot);
