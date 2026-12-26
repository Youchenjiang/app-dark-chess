/**
 * The board: which cells there are and which lines run through them
 */

export interface Grid {
  /** Cells along each edge; cells are numbered left to right, top to bottom */
  size: number;
  cellCount: number;
  /** For each cell, the cells passed when walking away from it, one list per direction */
  rays: number[][][];
  /** For each cell, the cells touching it */
  neighbours: number[][];
  /** Cells no line runs through, so a stone there can never be trapped */
  corners: number[];
}

const DIRECTIONS = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
];

export function createGrid(size: number): Grid {
  const isInside = (n: number) => n >= 0 && n < size;
  const rays = Array.from({ length: size * size }, (_, cell) =>
    DIRECTIONS.map(([dx, dy]) => {
      const ray: number[] = [];
      let x = (cell % size) + dx;
      let y = Math.floor(cell / size) + dy;
      for (; isInside(x) && isInside(y); x += dx, y += dy) ray.push(y * size + x);
      return ray;
    })
  );
  return {
    size,
    cellCount: size * size,
    rays,
    neighbours: rays.map(all => all.filter(ray => ray.length > 0).map(ray => ray[0])),
    corners: [0, size - 1, size * (size - 1), size * size - 1],
  };
}
