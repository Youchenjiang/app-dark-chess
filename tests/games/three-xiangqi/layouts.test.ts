/**
 * The drawn boards: shapes that hold for every size, and pictures that show the same points
 */

import { readFileSync } from 'fs';
import { join } from 'path';
import { inflateSync } from 'zlib';
import data from '../../../src/games/three-xiangqi/layouts.json';
import { toIndex } from '../../../src/games/three-xiangqi/geometry';
import { placePoints } from '../../../src/games/three-xiangqi/place';

type Point = number[];
const boards = [
  ...data.three.map(board => ({ ...board, sides: 3 })),
  ...data.two.map(board => ({ ...board, sides: 2 })),
];
const files = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const rows = [0, 1, 2, 3, 4];

/** Distance from b to the straight line through a and c, in ten thousandths of the board width */
const aside = (a: Point, b: Point, c: Point) =>
  Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) /
  Math.hypot(c[0] - a[0], c[1] - a[1]);

/** How strongly each place of a picture is painted, 0 to 255; made for the pictures of this game */
function readStrength(file: string) {
  const bytes = readFileSync(file);
  const chunks: Record<string, Buffer[]> = {};
  for (let at = 8; at < bytes.length; at += bytes.readUInt32BE(at) + 12) {
    const name = bytes.toString('latin1', at + 4, at + 8);
    (chunks[name] ??= []).push(bytes.subarray(at + 8, at + 8 + bytes.readUInt32BE(at)));
  }
  const width = chunks.IHDR[0].readUInt32BE(0);
  const height = chunks.IHDR[0].readUInt32BE(4);
  expect([...chunks.IHDR[0].subarray(8, 13)]).toEqual([8, 3, 0, 0, 0]); // One byte per place
  const raw = inflateSync(Buffer.concat(chunks.IDAT));
  const line = width + 1;
  const guess = (left: number, up: number, corner: number) => {
    const [a, b, c] = [left, up, corner].map(value => Math.abs(left + up - corner - value));
    return a <= b && a <= c ? left : b <= c ? up : corner;
  };
  for (let y = 0; y < height; y++) {
    for (let x = 1; x <= width; x++) {
      const at = y * line + x;
      const left = x > 1 ? raw[at - 1] : 0;
      const up = y > 0 ? raw[at - line] : 0;
      const corner = x > 1 && y > 0 ? raw[at - line - 1] : 0;
      const add = [0, left, up, (left + up) >> 1, guess(left, up, corner)][raw[y * line]];
      raw[at] = (raw[at] + add) & 255;
    }
  }
  const strengths = chunks.tRNS[0];
  return {
    width,
    at: (x: number, y: number) => strengths[raw[Math.round(y) * line + 1 + Math.round(x)]] ?? 255,
  };
}

describe.each(boards)('the board $name', ({ name, width, height, points, sides }) => {
  const at = (side: number, row: number, file: number) => points[toIndex(side, row, file)];
  const everySide = Array.from({ length: sides }, (_, side) => side);

  it('should have straight files, and rows that bend at the middle file only', () => {
    everySide.forEach(side => {
      files.forEach(file =>
        [1, 2, 3].forEach(row =>
          expect(aside(at(side, 0, file), at(side, row, file), at(side, 4, file))).toBeLessThan(2)
        )
      );
      rows.forEach(row =>
        [1, 2, 3].forEach(file => {
          expect(aside(at(side, row, 0), at(side, row, file), at(side, row, 4))).toBeLessThan(2);
          expect(aside(at(side, row, 4), at(side, row, file + 4), at(side, row, 8))).toBeLessThan(
            2
          );
        })
      );
    });
  });

  it('should have a plain rectangle at the bottom, and space for a piece at the edges', () => {
    rows.forEach(row =>
      files.forEach(file => {
        expect(at(0, row, file)[0]).toBe(at(0, 0, file)[0]);
        expect(at(0, row, file)[1]).toBe(at(0, row, 0)[1]);
      })
    );
    const { spacing } = placePoints(sides, 0, width, height * 2);
    points.forEach(([x, y]) => {
      expect(Math.min(x, width - x, y, height - y)).toBeGreaterThanOrEqual(spacing * 0.5);
    });
  });

  it('should show each point on the lines of the picture', () => {
    const picture = readStrength(
      join(__dirname, `../../../src/games/three-xiangqi/assets/${name}.png`)
    );
    const isDrawn = (...ends: Point[]) => {
      const [x, y] = [0, 1].map(
        axis =>
          (ends.reduce((sum, end) => sum + end[axis], 0) / ends.length / width) * picture.width
      );
      const near = [-1, 0, 1].flatMap(dx => [-1, 0, 1].map(dy => picture.at(x + dx, y + dy)));
      return Math.max(...near) > 150; // The river alone is far lighter
    };
    everySide.forEach(side =>
      rows.forEach(row =>
        files.forEach(file => {
          expect(isDrawn(at(side, row, file))).toBe(true);
          if (row < 4) expect(isDrawn(at(side, row, file), at(side, row + 1, file))).toBe(true);
          if (file < 8) expect(isDrawn(at(side, row, file), at(side, row, file + 1))).toBe(true);
        })
      )
    );
  });
});

describe('three sides', () => {
  it('should put every chariot on a corner of the outline', () => {
    data.three.forEach(({ points }) => {
      [1, 2].forEach(side =>
        [
          [0, 1],
          [8, 7],
        ].forEach(([outer, next]) => {
          const [chariot, along, ahead] = [
            toIndex(side, 0, outer),
            toIndex(side, 0, next),
            toIndex(side, 1, outer),
          ].map(index => points[index]);
          const [a, b] = [along, ahead].map(([x, y]) => Math.atan2(y - chariot[1], x - chariot[0]));
          const turn = Math.abs(((((a - b) * 180) / Math.PI + 540) % 360) - 180);
          expect(turn).toBeLessThan(150);
        })
      );
    });
  });

  it('should have a middle with three equal sides', () => {
    data.three.forEach(({ points }) => {
      const [a, b, c] = [0, 1, 2].map(side => points[toIndex(side, 4, 4)]);
      const [ab, bc, ca] = [
        [a, b],
        [b, c],
        [c, a],
      ].map(([[x, y], [u, v]]) => Math.hypot(x - u, y - v));
      expect(Math.max(ab, bc, ca) - Math.min(ab, bc, ca)).toBeLessThan(3);
    });
  });

  it('should show each player their own half as the plain one at the bottom', () => {
    [0, 1, 2].forEach(viewer => {
      const { spots, height } = placePoints(3, viewer, 340, 600);
      const own = (row: number, file: number) => spots[toIndex(viewer, row, file)];
      expect(own(0, 0).y).toBeCloseTo(own(0, 8).y);
      expect(own(0, 0).x).toBeCloseTo(own(4, 0).x);
      expect(own(0, 0).x).toBeLessThan(own(0, 8).x);
      expect(own(0, 0).y).toBeGreaterThan(height * 0.9);
    });
  });
});
