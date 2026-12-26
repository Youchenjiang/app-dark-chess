import {
  ARMY_SIZE,
  CENTRE,
  GROUND,
  NODES,
  RAIL_RUNS,
  RAIL_STEPS,
  ROAD_STEPS,
  SIDES,
  isBase,
  isCamp,
  nodeAt,
  placeOf,
} from '../../../src/games/three-luzhanqi/map';
import { layOut } from '../../../src/games/three-luzhanqi/geometry';

/** The same point seen from the next side */
const turned = (node: number) =>
  node >= CENTRE ? CENTRE + ((node - CENTRE + 1) % SIDES) : (node + GROUND) % CENTRE;
/** The board as in a mirror: left and right change places, and so do two of the sides */
const mirrored = (node: number) => {
  const { side, row, col } = placeOf(node);
  const other = (SIDES - side) % SIDES;
  return row < 0 ? CENTRE + other : nodeAt(other, row, 4 - col);
};
const sorted = (list: number[]) => [...list].sort((a, b) => a - b);

describe('The board for three armies', () => {
  it('should have 25 places, 5 camps and 2 headquarters for each side', () => {
    const nodes = Array.from({ length: GROUND }, (_, node) => node);
    expect(ARMY_SIZE).toBe(25);
    expect(nodes.filter(isCamp)).toHaveLength(5);
    expect(nodes.filter(isBase)).toHaveLength(2);
    expect(NODES).toBe(93);
  });

  it.each([
    ['turned', turned],
    ['mirrored', mirrored],
  ])('should be the same for every side: %s', (_, map) => {
    for (let node = 0; node < NODES; node++) {
      const other = map(node);
      expect(sorted(ROAD_STEPS[node].map(map))).toEqual(sorted(ROAD_STEPS[other]));
      expect(sorted(RAIL_STEPS[node].map(map))).toEqual(sorted(RAIL_STEPS[other]));
      expect(RAIL_RUNS[node].map(run => run.map(map).join()).sort()).toEqual(
        RAIL_RUNS[other].map(run => run.join()).sort()
      );
    }
  });

  it('should list every connection once, in both directions, and by road or by rail', () => {
    for (let node = 0; node < NODES; node++) {
      const steps = [...ROAD_STEPS[node], ...RAIL_STEPS[node]];
      expect(new Set(steps).size).toBe(steps.length);
      expect(steps.length).toBeGreaterThan(0);
      for (const other of ROAD_STEPS[node]) expect(ROAD_STEPS[other]).toContain(node);
      for (const other of RAIL_STEPS[node]) expect(RAIL_STEPS[other]).toContain(node);
    }
  });

  it.each([
    [300, 330],
    [340, 612],
    [600, 1000],
  ])('should fit a board of %i by %i without pieces on top of each other', (width, height) => {
    for (const viewer of [0, 1, 2]) {
      const { spots, pieceWidth, pieceHeight } = layOut(width, height, viewer);
      spots.forEach((a, i) => {
        const halfWidth = (pieceWidth * a.scale) / 2;
        const halfHeight = (pieceHeight * a.scale) / 2;
        expect(a.x - halfWidth).toBeGreaterThanOrEqual(0);
        expect(a.x + halfWidth).toBeLessThanOrEqual(width);
        expect(a.y - halfHeight).toBeGreaterThanOrEqual(0);
        expect(a.y + halfHeight).toBeLessThanOrEqual(height);
        for (const b of spots.slice(i + 1)) {
          const isApart =
            Math.abs(a.x - b.x) >= halfWidth + (pieceWidth * b.scale) / 2 ||
            Math.abs(a.y - b.y) >= halfHeight + (pieceHeight * b.scale) / 2;
          expect(isApart).toBe(true);
        }
      });
    }
  });

  it('should put the viewer below, with places large enough for a finger', () => {
    for (const viewer of [0, 1, 2]) {
      const { spots } = layOut(326, 598, viewer);
      const own = spots.filter((_, node) => node < CENTRE && placeOf(node).side === viewer);
      const others = spots.filter((_, node) => node < CENTRE && placeOf(node).side !== viewer);
      expect(Math.min(...own.map(spot => spot.y))).toBeGreaterThan(
        Math.max(...others.map(spot => spot.y))
      );
      own.forEach(spot => {
        expect(spot.width).toBeGreaterThanOrEqual(40);
        expect(spot.height).toBeGreaterThanOrEqual(40);
      });
    }
  });
});
