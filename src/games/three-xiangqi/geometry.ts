/**
 * The board as a network of points: which point is next to which, for two or three sides.
 * Pure TypeScript - NO React dependencies
 *
 * Every side brings half an ordinary board: 9 files (0 on its own left) by 5 rows (0 at its own
 * back, 4 at the river). With three sides, files 0 to 3 run on into the neighbour on the left and
 * files 5 to 8 into the one on the right. The middle file runs on into both.
 */

export const FILES = 9;
export const ROWS = 5;
export const SIDE_POINTS = FILES * ROWS;
const LAST_ROW = ROWS - 1;
const MIDDLE = 4;

export interface Point {
  side: number;
  row: number;
  file: number;
}

export const toIndex = (side: number, row: number, file: number): number =>
  side * SIDE_POINTS + row * FILES + file;

export const toPoint = (index: number): Point => ({
  side: Math.floor(index / SIDE_POINTS),
  row: Math.floor((index % SIDE_POINTS) / FILES),
  file: index % FILES,
});

export const isPalace = (index: number): boolean => {
  const { row, file } = toPoint(index);
  return row <= 2 && file >= 3 && file <= 5;
};

/** A straight line leaving a point. Points before `from` belong to another line as well. */
export interface Ray {
  points: number[];
  /** Where the middle file splits, the second line repeats the first up to the river */
  from: number;
}

/** A jump that is stopped by a piece standing on `leg` */
export interface Jump {
  leg: number;
  to: number;
}

export interface Geometry {
  sides: number;
  points: number;
  /** Lines for the chariot and the cannon */
  rays: Ray[][];
  horse: Jump[][];
  /** Jumps that end on a point, with where they started in `to` */
  horseInto: Jump[][];
  elephant: Jump[][];
  guard: number[][];
  general: number[][];
  /** By the side a soldier set out from, then by point */
  soldier: number[][][];
  /** From where such a soldier reaches a point */
  soldierInto: number[][][];
}

/** The points across the river from the front of a file: two for the middle file of three sides */
export function across(sides: number, side: number, file: number): number[] {
  const other = FILES - 1 - file;
  if (sides === 2) return [toIndex(1 - side, LAST_ROW, other)];
  const right = toIndex((side + 1) % 3, LAST_ROW, other);
  const left = toIndex((side + 2) % 3, LAST_ROW, other);
  if (file === MIDDLE) return [left, right];
  return file < MIDDLE ? [left] : [right];
}

function buildGeometry(sides: number): Geometry {
  const points = sides * SIDE_POINTS;
  const all = Array.from({ length: points }, (_, index) => index);
  const inside = (row: number, file: number) => row >= 0 && row < ROWS && file >= 0 && file < FILES;

  /** Points on the way down a file of the side it leads into, from the river to the back */
  const downFrom = (front: number): number[] =>
    Array.from({ length: ROWS }, (_, i) => front - i * FILES);

  const rays = all.map(index => {
    const { side, row, file } = toPoint(index);
    const line = (dr: number, df: number): number[] => {
      const found: number[] = [];
      for (let r = row + dr, f = file + df; inside(r, f); r += dr, f += df) {
        found.push(toIndex(side, r, f));
      }
      return found;
    };
    const forward = line(1, 0);
    return [
      { points: line(-1, 0), from: 0 },
      { points: line(0, -1), from: 0 },
      { points: line(0, 1), from: 0 },
      ...across(sides, side, file).map((front, branch) => ({
        points: [...forward, ...downFrom(front)],
        from: branch === 0 ? 0 : forward.length,
      })),
    ].filter(ray => ray.points.length > 0);
  });

  /** One step along a line, then one more step slanting away: always across a square */
  const horse = all.map(index => {
    const { side, row, file } = toPoint(index);
    const jumps: Jump[] = [];
    const add = (leg: number, to: number) => jumps.push({ leg, to });

    // Backwards
    if (row > 0) {
      const leg = toIndex(side, row - 1, file);
      [-1, 1].forEach(df => {
        if (inside(row - 2, file + df)) add(leg, toIndex(side, row - 2, file + df));
      });
    }
    // Sideways; from the front row the slanting step can cross the river
    [-1, 1].forEach(df => {
      if (!inside(row, file + df)) return;
      const leg = toIndex(side, row, file + df);
      if (!inside(row, file + 2 * df)) return;
      if (row > 0) add(leg, toIndex(side, row - 1, file + 2 * df));
      if (row < LAST_ROW) add(leg, toIndex(side, row + 1, file + 2 * df));
      else {
        // The square between these two files on the far bank
        const bank = Math.min(file + df, file + 2 * df) < MIDDLE ? 0 : FILES - 1;
        const [far] = across(sides, side, bank);
        add(leg, toIndex(toPoint(far).side, LAST_ROW, FILES - 1 - (file + 2 * df)));
      }
    });
    // Forwards
    if (row <= LAST_ROW - 2) {
      const leg = toIndex(side, row + 1, file);
      [-1, 1].forEach(df => {
        if (inside(row + 2, file + df)) add(leg, toIndex(side, row + 2, file + df));
      });
    } else if (row === LAST_ROW - 1) {
      const leg = toIndex(side, LAST_ROW, file);
      [-1, 1].forEach(df => {
        if (!inside(row, file + df)) return;
        const bank = Math.min(file, file + df) < MIDDLE ? 0 : FILES - 1;
        const [far] = across(sides, side, bank);
        add(leg, toIndex(toPoint(far).side, LAST_ROW, FILES - 1 - (file + df)));
      });
    } else {
      across(sides, side, file).forEach(leg => {
        const far = toPoint(leg);
        [-1, 1].forEach(df => {
          if (inside(LAST_ROW - 1, far.file + df)) {
            add(leg, toIndex(far.side, LAST_ROW - 1, far.file + df));
          }
        });
      });
    }
    return jumps;
  });

  const slants = [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ];
  const elephant = all.map(index => {
    const { side, row, file } = toPoint(index);
    return slants
      .filter(([dr, df]) => inside(row + 2 * dr, file + 2 * df))
      .map(([dr, df]) => ({
        leg: toIndex(side, row + dr, file + df),
        to: toIndex(side, row + 2 * dr, file + 2 * df),
      }));
  });

  const inPalace = (steps: number[][]) =>
    all.map(index => {
      if (!isPalace(index)) return [];
      const { side, row, file } = toPoint(index);
      return steps
        .filter(([dr, df]) => inside(row + dr, file + df))
        .map(([dr, df]) => toIndex(side, row + dr, file + df))
        .filter(isPalace);
    });

  const soldier = Array.from({ length: sides }, (_, home) =>
    all.map(index => {
      const { side, row, file } = toPoint(index);
      if (side === home) {
        return row < LAST_ROW ? [toIndex(side, row + 1, file)] : across(sides, side, file);
      }
      const steps = row > 0 ? [toIndex(side, row - 1, file)] : [];
      if (file > 0) steps.push(toIndex(side, row, file - 1));
      if (file < FILES - 1) steps.push(toIndex(side, row, file + 1));
      return steps;
    })
  );

  const reverse = (steps: number[][]): number[][] =>
    all.map(to => all.filter(from => steps[from].includes(to)));

  return {
    sides,
    points,
    rays,
    horse,
    horseInto: all.map(to =>
      all.flatMap(from =>
        horse[from].filter(jump => jump.to === to).map(({ leg }) => ({ leg, to: from }))
      )
    ),
    elephant,
    guard: inPalace(slants),
    general: inPalace([
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ]),
    soldier,
    soldierInto: soldier.map(reverse),
  };
}

const built = new Map<number, Geometry>();

export function getGeometry(sides: number): Geometry {
  let geometry = built.get(sides);
  if (!geometry) {
    geometry = buildGeometry(sides);
    built.set(sides, geometry);
  }
  return geometry;
}
