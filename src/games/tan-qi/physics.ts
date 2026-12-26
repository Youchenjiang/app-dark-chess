/**
 * What happens when a piece is let go: sliding, knocking and falling off the sand.
 *
 * Every phone has to come to the same end, so this uses only + - * / and Math.sqrt, which are
 * exact to the last digit everywhere (Math.sin and its like are not), and fixed steps of time.
 */

import { CATAPULT, UNITS } from './units';

/** Across and down from the middle of the arena */
export type Spot = [x: number, y: number];

export interface Shot {
  piece: number;
  /** The way it flies, opposite to the pull. Whole numbers; the length is the strength. */
  dx: number;
  dy: number;
}

export interface Ground {
  radius: number;
  /** For the first few shots nothing can fall off */
  isFenced: boolean;
}

/** Longest pull, as the length of a shot */
export const FULL_PULL = 200;

export const STEPS_A_SECOND = 60;
const STEP = 1 / STEPS_A_SECOND;
const MOST_STEPS = STEPS_A_SECOND * 8;
/** Speed lost on sand, units a second every second: they are heavy, and slide for a while */
export const FRICTION = 620;
/** Speed kept in a knock, and against the fence */
const BOUNCE = 0.86;
const FENCE_BOUNCE = 0.35;
/** A stone thrown through the air is this long on its way, however far that is */
export const FLIGHT_STEPS = 48;
/** How far it flies at a full pull */
export const FLIGHT_LENGTH = 1500;
/** Where it lands, everybody this near is pushed away */
export const BLAST_RADIUS = 290;
const BLAST_SPEED = 1010;

/** Something to see and to hear: a knock, a landing, or a fall */
export interface Event {
  step: number;
  kind: 'knock' | 'land' | 'fall';
  x: number;
  y: number;
  /** Speed of the knock, 0 for the others */
  force: number;
}

export interface Outcome {
  /** Where everybody ends, in whole numbers; null for whoever is off the sand */
  spots: (Spot | null)[];
  steps: number;
  events: Event[];
}

/** Called after every step with where everybody is and which way they go */
export type Watcher = (step: number, x: number[], y: number[], isOn: boolean[]) => void;

export function simulate(
  spots: (Spot | null)[],
  kinds: readonly number[],
  { piece, dx, dy }: Shot,
  { radius, isFenced }: Ground,
  watch?: Watcher
): Outcome {
  const count = spots.length;
  const x = spots.map(spot => (spot ? spot[0] : 0));
  const y = spots.map(spot => (spot ? spot[1] : 0));
  const vx = spots.map(() => 0);
  const vy = spots.map(() => 0);
  const isOn = spots.map(spot => spot !== null);
  const size = kinds.map(kind => UNITS[kind].radius);
  const mass = kinds.map(kind => UNITS[kind].mass);
  const events: Event[] = [];

  let flight = 0;
  const [startX, startY] = [x[piece], y[piece]];
  if (kinds[piece] === CATAPULT) {
    flight = FLIGHT_STEPS;
  } else {
    const { speed } = UNITS[kinds[piece]];
    vx[piece] = (dx / FULL_PULL) * speed;
    vy[piece] = (dy / FULL_PULL) * speed;
  }

  /** Off the edge, or back from the fence */
  const checkEdge = (i: number, step: number) => {
    const distance = Math.sqrt(x[i] * x[i] + y[i] * y[i]);
    if (!isFenced) {
      if (distance <= radius) return;
      isOn[i] = false;
      events.push({ step, kind: 'fall', x: x[i], y: y[i], force: 0 });
      return;
    }
    const most = radius - size[i];
    if (distance <= most) return;
    const nx = x[i] / distance;
    const ny = y[i] / distance;
    x[i] = nx * most;
    y[i] = ny * most;
    const out = vx[i] * nx + vy[i] * ny;
    if (out <= 0) return;
    vx[i] -= (1 + FENCE_BOUNCE) * out * nx;
    vy[i] -= (1 + FENCE_BOUNCE) * out * ny;
    if (out > 140) events.push({ step, kind: 'knock', x: x[i], y: y[i], force: out * 0.6 });
  };

  const land = (step: number) => {
    events.push({ step, kind: 'land', x: x[piece], y: y[piece], force: 0 });
    checkEdge(piece, step);
    if (!isOn[piece]) return;
    for (let i = 0; i < count; i++) {
      if (i === piece || !isOn[i]) continue;
      const ax = x[i] - x[piece];
      const ay = y[i] - y[piece];
      const distance = Math.sqrt(ax * ax + ay * ay);
      const gap = distance - size[i];
      if (gap >= BLAST_RADIUS) continue;
      const near = gap <= 0 ? 1 : 1 - gap / BLAST_RADIUS;
      const speed = (BLAST_SPEED * (0.35 + 0.65 * near)) / mass[i];
      // Hit right on top: pushed on the way the stone came
      const length = Math.sqrt(dx * dx + dy * dy);
      vx[i] += speed * (distance > 1 ? ax / distance : dx / length);
      vy[i] += speed * (distance > 1 ? ay / distance : dy / length);
    }
  };

  /** Pushes two apart that touch, and lets them knock */
  const meet = (i: number, j: number, step: number) => {
    const reach = size[i] + size[j];
    const ax = x[j] - x[i];
    if (ax >= reach || ax <= -reach) return;
    const ay = y[j] - y[i];
    const square = ax * ax + ay * ay;
    if (square >= reach * reach) return;
    const distance = Math.sqrt(square);
    const nx = distance > 0 ? ax / distance : 1;
    const ny = distance > 0 ? ay / distance : 0;
    const share = mass[j] / (mass[i] + mass[j]);
    const overlap = reach - distance;
    x[i] -= nx * overlap * share;
    y[i] -= ny * overlap * share;
    x[j] += nx * overlap * (1 - share);
    y[j] += ny * overlap * (1 - share);
    const speed = (vx[i] - vx[j]) * nx + (vy[i] - vy[j]) * ny;
    if (speed <= 0) return;
    const push = (1 + BOUNCE) * speed;
    vx[i] -= push * share * nx;
    vy[i] -= push * share * ny;
    vx[j] += push * (1 - share) * nx;
    vy[j] += push * (1 - share) * ny;
    if (speed > 35) {
      const part = size[i] / reach;
      events.push({ step, kind: 'knock', x: x[i] + ax * part, y: y[i] + ay * part, force: speed });
    }
  };

  let step = 0;
  while (step < MOST_STEPS) {
    step++;
    let isMoving = false;
    if (flight > 0) {
      flight--;
      const part = ((1 - flight / FLIGHT_STEPS) * FLIGHT_LENGTH) / FULL_PULL;
      x[piece] = startX + dx * part;
      y[piece] = startY + dy * part;
      if (flight === 0) land(step);
      isMoving = true;
    }
    for (let i = 0; i < count; i++) {
      if (!isOn[i] || (vx[i] === 0 && vy[i] === 0)) continue;
      const speed = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]);
      const left = speed - FRICTION * STEP;
      if (left <= 0) {
        vx[i] = 0;
        vy[i] = 0;
        continue;
      }
      vx[i] *= left / speed;
      vy[i] *= left / speed;
      x[i] += vx[i] * STEP;
      y[i] += vy[i] * STEP;
      isMoving = true;
    }
    if (flight === 0 && isMoving) {
      for (let i = 0; i < count; i++) {
        if (!isOn[i]) continue;
        const isStill = vx[i] === 0 && vy[i] === 0 && i !== piece;
        for (let j = i + 1; j < count; j++) {
          if (!isOn[j] || (isStill && vx[j] === 0 && vy[j] === 0 && j !== piece)) continue;
          meet(i, j, step);
        }
      }
      for (let i = 0; i < count; i++) {
        if (isOn[i] && (vx[i] !== 0 || vy[i] !== 0)) checkEdge(i, step);
      }
    }
    watch?.(step, x, y, isOn);
    if (!isMoving) break;
  }

  return {
    // -0 would not survive its way through storage
    spots: spots.map((_, i) => (isOn[i] ? [Math.round(x[i]) + 0, Math.round(y[i]) + 0] : null)),
    steps: step,
    events,
  };
}
