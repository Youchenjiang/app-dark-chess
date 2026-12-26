/**
 * Where every point lies on the screen. The viewer's own ground fills the lower half, so its
 * pieces are the largest and easiest to press; the two rivals share the upper half.
 */

import { CENTRE, COLS, NODES, ROWS, SIDES, placeOf } from './map';

export interface Spot {
  /** Middle of the point */
  x: number;
  y: number;
  /** Size of a piece here, against one on the viewer's own ground */
  scale: number;
  /** Space around the point that belongs to it, for pressing */
  width: number;
  height: number;
}

export interface Geometry {
  spots: Spot[];
  /** A piece on the viewer's own ground */
  pieceWidth: number;
  pieceHeight: number;
}

/** Heights in rows of the upper half: middle, and one row of the lower half */
const MIDDLE = 2.3;
const OWN_ROW = 1.18;
/** Between the two rivals, for the railway that turns there; in columns of the upper half */
const GAP = 0.45;
const MARGIN = 3;
/** A piece is never flatter or taller than this */
const TALLEST = 0.92;

/** Seats as the viewer sees them: 0 below, 1 at the upper right, 2 at the upper left */
export const seatOf = (side: number, viewer: number) => (side - viewer + SIDES) % SIDES;

export function layOut(width: number, height: number, viewer: number): Geometry {
  const row = height / (ROWS + MIDDLE + ROWS * OWN_ROW);
  const col = width / (2 * COLS + GAP);
  const ownRow = row * OWN_ROW;
  const ownCol = width / COLS;

  const farWidth = col - MARGIN;
  const farHeight = Math.min(row - MARGIN, farWidth * TALLEST);
  const growth = Math.min(
    (ownCol - 2 * MARGIN) / farWidth,
    (ownRow - MARGIN) / farHeight,
    1.55 // Larger only looks clumsy
  );
  const far = 1 / growth;

  const spots = Array.from({ length: NODES }, (_, node): Spot => {
    const place = placeOf(node);
    const seat = seatOf(place.side, viewer);
    // Columns of the rivals count from their own left, which is the viewer's right
    const farX = (column: number) =>
      seat === 1 ? width - (column + 0.5) * col : (COLS - column - 0.5) * col;

    if (node >= CENTRE) {
      const top = ROWS * row;
      return {
        x: seat === 0 ? width / 2 : farX(2),
        y: top + (seat === 0 ? MIDDLE - 0.72 : 0.72) * row,
        scale: (1 + far) / 2,
        width: col * 2,
        height: row * 1.1,
      };
    }
    if (seat === 0) {
      return {
        x: (place.col + 0.5) * ownCol,
        y: (ROWS + MIDDLE) * row + (place.row + 0.5) * ownRow,
        scale: 1,
        width: ownCol,
        height: ownRow,
      };
    }
    return {
      x: farX(place.col),
      y: (ROWS - place.row - 0.5) * row,
      scale: far,
      width: col,
      height: row,
    };
  });

  return { spots, pieceWidth: farWidth * growth, pieceHeight: farHeight * growth };
}
