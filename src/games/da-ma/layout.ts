/**
 * Where everything is on the board, counted in places (squares of the road)
 */

import { COLUMNS, HOME, ROWS, SPOTS, START } from './path';

/** The row under the road with the waiting horses and the dice */
export const TRAY_HEIGHT = 1.7;
export const BOARD_ROWS = ROWS + TRAY_HEIGHT;

export interface Point {
  x: number;
  y: number;
}

/** Home takes the middle: two columns and four rows */
export const HOME_AREA = { left: 2, top: 2, width: 2, height: 4 };
/** Waiting horses on the left, below the first place; the dice right of them */
export const START_WIDTH = 2.55;
export const DICE_AREA = { left: START_WIDTH + 0.15, width: COLUMNS - START_WIDTH - 0.25 };

/** Middle of a place on the road. Home is entered from below, so a horse stops at its foot. */
export function centerOf(place: number): Point {
  const { column, row } =
    place === HOME
      ? { column: HOME_AREA.left, row: HOME_AREA.top + HOME_AREA.height - 1 }
      : SPOTS[place];
  return { x: column + 0.5, y: row + 0.5 };
}

/** Middle of the horses this player has waiting */
export const waitingSpotOf = (player: number, playerCount: number): Point => ({
  x: (START_WIDTH * (player + 0.5)) / playerCount,
  y: ROWS + TRAY_HEIGHT / 2 + 0.14,
});

/** Middle of a horse at home: a row for each player */
export const homeSpotOf = (player: number, playerCount: number, index: number): Point => ({
  x: HOME_AREA.left + 0.31 + index * 0.46,
  y: HOME_AREA.top + 1.4 + (playerCount === 2 ? 0.35 : 0) + player * 0.9,
});

/** Every place a horse touches on its way, both ends included */
export function wayOf(player: number, playerCount: number, from: number, to: number): Point[] {
  return Array.from({ length: to - from + 1 }, (_, i) =>
    from + i === START ? waitingSpotOf(player, playerCount) : centerOf(from + i)
  );
}

/** Lines between neighbouring squares that do not follow each other on the road */
export interface Wall {
  left: number;
  top: number;
  isUpright: boolean;
}
export const WALLS: readonly Wall[] = findWalls();

function findWalls(): Wall[] {
  const placeAt = (column: number, row: number) => {
    const place = SPOTS.findIndex(spot => spot.column === column && spot.row === row);
    return place < 0 ? HOME : place;
  };
  const walls: Wall[] = [];
  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < COLUMNS; column++) {
      const place = placeAt(column, row);
      const isShut = (other: number) => Math.abs(other - place) > 1;
      if (column + 1 < COLUMNS && isShut(placeAt(column + 1, row))) {
        walls.push({ left: column + 1, top: row, isUpright: true });
      }
      if (row + 1 < ROWS && isShut(placeAt(column, row + 1))) {
        walls.push({ left: column, top: row + 1, isUpright: false });
      }
    }
  }
  return walls;
}
