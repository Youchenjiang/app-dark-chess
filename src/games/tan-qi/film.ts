/**
 * The film of a shot: the same steps as the rules take, written down for the board to play
 */

import type { Showing } from '../types';
import type { LastShot } from './engine';
import { FLIGHT_STEPS, STEPS_A_SECOND, Spot, simulate } from './physics';
import { CATAPULT, kindOf } from './units';

/** The one that shoots is pulled back, so that one sees who and where to */
export const WIND_UP_MS = 420;
/** Back to its place once it is let go */
export const SNAP_MS = 70;
/** Whoever falls goes on for so long */
export const FALL_MS = 380;
/** A look at how it ended, before the next player */
const REST_MS = 150;
/** Between two pictures of the film; in between the pieces go straight on */
const EVERY_STEPS = 4;
const MOST_RINGS = 7;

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

export interface Film {
  /** One for every piece that was on the sand */
  tracks: (Track | null)[];
  rings: Ring[];
  sounds: Showing['sounds'];
  /** From the moment it is let go until everything lies still */
  ms: number;
}

export function filmOf({ spots, ...shot }: LastShot): Film {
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

  const { events, steps } = simulate(spots, shot, shot, (step, x, y, isOn) => {
    tracks.forEach((track, i) => {
      if (!track || track.falls !== null) return;
      const [oldX, oldY] = before[i];
      const spot: Spot = [x[i], y[i]];
      const isMoving = x[i] !== oldX || y[i] !== oldY;
      before[i] = spot;
      if (!isOn[i]) {
        // On over the edge, the way it was going
        const part = (FALL_MS / msOf(1)) * 0.45;
        add(track, step, spot);
        add(track, step + (FALL_MS * STEPS_A_SECOND) / 1000, [
          x[i] + (x[i] - oldX) * part,
          y[i] + (y[i] - oldY) * part,
        ]);
        track.falls = msOf(step);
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
    heard.push({
      at,
      spot: [x, y],
      force: Math.min(1, force / 2600),
      isBlast: kind === 'land' && kindOf(shot.piece) === CATAPULT,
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
    ...falls.map(at => ({ at: at + 90, sound: 'capture' as const })),
  ].sort((a, b) => a.at - b.at);

  const lastFall = falls.length > 0 ? Math.max(...falls) + FALL_MS : 0;
  return { tracks, rings, sounds, ms: Math.max(msOf(steps), lastFall) + REST_MS };
}

export const FLIGHT_MS = msOf(FLIGHT_STEPS);

/** Before it flies; somebody who pulls it by hand has seen the first part of that already */
export const leadOf = (isByHand: boolean) => (isByHand ? 0 : WIND_UP_MS) + SNAP_MS;

export function showingOf(shot: LastShot, isByHand: boolean): Showing {
  const { sounds, ms } = filmOf(shot);
  const lead = leadOf(isByHand);
  return { ms: ms + lead, sounds: sounds.map(({ at, sound }) => ({ at: at + lead, sound })) };
}
