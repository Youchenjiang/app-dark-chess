/**
 * The film of a shot: the same steps as the rules take, written down for the board to play
 */

import type { Showing } from '../types';
import type { LastShot } from './engine';
import { FLIGHT_STEPS, STEPS_A_SECOND, Spot, simulate } from './physics';
import { CATAPULT } from './units';

/** Somebody else's shot is shown before it goes, so that one sees who and where to */
export const WIND_UP_MS = 620;
/** Whoever is pushed off goes on over the bank for so long, and then breaks */
export const OFF_MS = 240;
export const BREAK_MS = 640;
const FALL_MS = OFF_MS + BREAK_MS;
/** Up to there, in units from the edge: on the bank, where everybody can see it break */
const OFF = 45;
/** A look at how it ended, before the next player */
const REST_MS = 150;
/** Between two pictures of the film; in between the pieces go straight on */
const EVERY_STEPS = 3;
const MOST_RINGS = 6;
/** Sand thrown up behind a piece: one cloud every so many units, while it is fast enough */
const DUST_EVERY = 150;
const DUST_SPEED = 260;
const MOST_DUST = 14;
export const DUST_MS = 900;

/** The spot on the way from one to the other, or on beyond it, that is so far from the middle */
const crossing = ([x, y]: Spot, [toX, toY]: Spot, reach: number): Spot => {
  const [wayX, wayY] = [toX - x, toY - y];
  const [a, b] = [wayX * wayX + wayY * wayY, x * wayX + y * wayY];
  const part = (Math.sqrt(b * b + a * (reach * reach - x * x - y * y)) - b) / a;
  return [x + wayX * part, y + wayY * part];
};

const msOf = (steps: number) => (steps * 1000) / STEPS_A_SECOND;

/** One place, or where it is at which moment */
export interface Track {
  /** Milliseconds from the moment it is let go */
  at: number[];
  spots: Spot[];
  /** When it goes over the edge */
  falls: number | null;
}

export interface Ring {
  at: number;
  spot: Spot;
  /** 0 to 1 */
  force: number;
  isBlast: boolean;
}

export interface Dust {
  at: number;
  spot: Spot;
  /** 0 to 1 */
  size: number;
}

export interface Film {
  /** One for every piece that was on the sand */
  tracks: (Track | null)[];
  dust: Dust[];
  rings: Ring[];
  sounds: Showing['sounds'];
  /** From the moment it is let go until everything lies still */
  ms: number;
}

export function filmOf({ spots, ...shot }: LastShot, kinds: readonly number[]): Film {
  const tracks = spots.map((spot): Track | null =>
    spot ? { at: [0], spots: [spot], falls: null } : null
  );
  /** Written down before the last picture, and the last one that was */
  const add = (track: Track, step: number, spot: Spot) => {
    track.at.push(msOf(step));
    track.spots.push(spot);
  };
  const before = spots.map(spot => spot ?? ([0, 0] as Spot));
  const isStill = spots.map(() => true);
  const isThrown = kinds[shot.piece] === CATAPULT;
  const dust: Dust[] = [];
  /** Since the last cloud; the first one comes at once */
  const gone = spots.map(() => DUST_EVERY);
  const follow = (i: number, step: number, [x, y]: Spot, [oldX, oldY]: Spot) => {
    if (isThrown && i === shot.piece) return;
    const way = Math.sqrt((x - oldX) ** 2 + (y - oldY) ** 2);
    const speed = way * STEPS_A_SECOND;
    gone[i] += way;
    if (speed < DUST_SPEED || gone[i] < DUST_EVERY) return;
    gone[i] = 0;
    dust.push({ at: msOf(step), spot: [oldX, oldY], size: Math.min(1, speed / 1400) });
  };

  const { events, steps } = simulate(spots, kinds, shot, shot, (step, x, y, isOn) => {
    tracks.forEach((track, i) => {
      if (!track || track.falls !== null) return;
      const [oldX, oldY] = before[i];
      const spot: Spot = [x[i], y[i]];
      const isMoving = x[i] !== oldX || y[i] !== oldY;
      before[i] = spot;
      if (isMoving) follow(i, step, spot, [oldX, oldY]);
      if (!isOn[i]) {
        track.falls = msOf(step);
        const goesOn = step + (OFF_MS * STEPS_A_SECOND) / 1000;
        if (isThrown && i === shot.piece && step <= FLIGHT_STEPS) {
          // It came down beyond the edge: shown as if that were on the bank
          const from = track.spots[0];
          const end = crossing(from, spot, shot.radius + OFF);
          track.at = [0, track.falls, msOf(goesOn)];
          track.spots = [from, end, end];
          return;
        }
        const end = crossing([oldX, oldY], spot, shot.radius + OFF);
        add(track, step, spot);
        // Slower and slower
        add(track, step + (goesOn - step) * 0.4, [
          spot[0] + (end[0] - spot[0]) * 0.7,
          spot[1] + (end[1] - spot[1]) * 0.7,
        ]);
        add(track, goesOn, end);
        return;
      }
      if (isMoving === isStill[i]) {
        // It begins to move, or has come to rest
        add(track, isMoving ? step - 1 : step, isMoving ? [oldX, oldY] : spot);
      } else if (isMoving && step % EVERY_STEPS === 0) {
        add(track, step, spot);
      }
      isStill[i] = !isMoving;
    });
  });

  // Moments have to rise
  tracks.forEach(track => {
    if (!track) return;
    for (let i = 1; i < track.at.length; i++) {
      if (track.at[i] <= track.at[i - 1]) track.at[i] = track.at[i - 1] + 0.5;
    }
  });

  // A knock that is still being pushed apart in the next step is not another one
  const heard: Film['rings'] = [];
  events.forEach(({ step, kind, x, y, force }) => {
    if (kind === 'fall') return;
    const at = msOf(step);
    const isAgain = heard.some(
      ring => at - ring.at < 60 && Math.abs(ring.spot[0] - x) + Math.abs(ring.spot[1] - y) < 120
    );
    if (isAgain) return;
    const landing = tracks[shot.piece]!;
    heard.push({
      at,
      spot: kind === 'land' && landing.falls === at ? landing.spots[1] : [x, y],
      force: Math.min(1, force / 1300),
      isBlast: kind === 'land',
    });
  });
  const rings = [...heard]
    .sort((a, b) => Number(b.isBlast) - Number(a.isBlast) || b.force - a.force)
    .slice(0, MOST_RINGS);

  const falls = events.filter(({ kind }) => kind === 'fall').map(({ step }) => msOf(step));
  const sounds: Film['sounds'] = [
    ...heard
      .filter(({ force, isBlast }) => isBlast || force > 0.08)
      .map(({ at }) => ({ at, sound: 'move' as const })),
    ...falls.map(at => ({ at: at + OFF_MS, sound: 'capture' as const })),
  ].sort((a, b) => a.at - b.at);

  const lastFall = falls.length > 0 ? Math.max(...falls) + FALL_MS : 0;
  // The heaviest clouds, in the order they come
  const clouds = [...dust]
    .sort((a, b) => b.size - a.size)
    .slice(0, MOST_DUST)
    .sort((a, b) => a.at - b.at);
  return {
    tracks,
    dust: clouds,
    rings,
    sounds,
    ms: Math.max(msOf(steps), lastFall) + REST_MS,
  };
}

export const FLIGHT_MS = msOf(FLIGHT_STEPS);

/** Before it goes; somebody who pulled it by hand has seen that already */
export const leadOf = (isByHand: boolean) => (isByHand ? 0 : WIND_UP_MS);

export function showingOf(shot: LastShot, kinds: readonly number[], isByHand: boolean): Showing {
  const { sounds, ms } = filmOf(shot, kinds);
  const lead = leadOf(isByHand);
  return { ms: ms + lead, sounds: sounds.map(({ at, sound }) => ({ at: at + lead, sound })) };
}
