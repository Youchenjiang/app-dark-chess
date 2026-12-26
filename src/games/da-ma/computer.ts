/**
 * Computer players: try every way to use the dice they have, and judge what each leaves behind.
 *
 * Playing the others' next throws out as well made no measurable difference, so nobody does.
 */

import type { Level, ThinkingOptions } from '../types';
import { Action, DICE, HORSES, Horses, State, WALL, engine, findTarget, moveHorse } from './engine';
import { HOME, START, isShared } from './path';

/**
 * What things are worth, counted in steps. Fitted to who won 7000 games between computers.
 */
const WORTH = {
  /** Below zero, as a horse at home has no use for a die any more */
  home: -8,
  wall: 1.6,
  station: 0.3,
  /** Taken off for a horse that has not left yet, on top of the steps it lacks */
  waiting: 3,
  /** Another throw earned */
  extraThrow: 9.3,
  /** How much of what may be knocked back counts as lost */
  risk: 0.75,
  /** What the others have, against one's own */
  rivals: 1.1,
};

interface Style {
  /** How often it moves without looking at all */
  slips: number;
  /** Judgement is off by up to this many steps */
  noise: number;
}

const STYLES: Record<Level, Style> = {
  easy: { slips: 0.5, noise: 20 },
  normal: { slips: 0, noise: 35 },
  hard: { slips: 0, noise: 0 },
};

export function chooseAction(
  view: State,
  player: number,
  level: Level,
  { random, isPastDeadline }: ThinkingOptions
): Action {
  const actions = engine.legalActions(view, player);
  const { slips, noise } = STYLES[level];
  if (actions.length === 1) return actions[0];
  if (random() < slips) return actions[Math.floor(random() * actions.length)];

  let best = actions[0];
  let bestValue = -Infinity;
  for (const plan of findPlans(view, player, isPastDeadline)) {
    const value = judge(plan, player) + noise * random();
    if (value > bestValue) {
      best = plan.first;
      bestValue = value;
    }
  }
  return best;
}

interface Position {
  horses: Horses;
  throwsAgain: boolean;
}

/** What is left after using all dice, and the move it starts with */
interface Plan extends Position {
  first: Action;
}

/** Every different outcome of the dice that are left */
function findPlans(state: State, player: number, isPastDeadline: () => boolean): Plan[] {
  const plans: Plan[] = [];
  const seen = new Set<string>();

  const search = (position: Position, left: readonly number[], first: Action | null) => {
    const { horses } = position;
    let isDone = true;
    for (let from = START; from < HOME; from++) {
      for (const die of new Set(left)) {
        const to = findTarget(horses, player, from, die);
        if (to === null) continue;
        isDone = false;
        const after = moveHorse(horses, player, from, to);
        const isHit = after.some((places, other) => other !== player && places !== horses[other]);
        const next = {
          horses: after,
          throwsAgain: position.throwsAgain || isHit,
        };
        const rest = [...left];
        rest.splice(rest.indexOf(die), 1);
        const key = `${rest}|${after.join(';')}`;
        if (seen.has(key) || (first && isPastDeadline())) continue;
        seen.add(key);
        search(next, rest, first ?? { kind: 'move', from, die });
      }
    }
    if (isDone && first) plans.push({ ...position, first });
  };
  search(state, state.left, null);
  return plans;
}

/** How good it is for this player to leave the board like this */
function judge({ horses, throwsAgain }: Position, player: number): number {
  if (horses[player][HOME] === HORSES) return Infinity;
  const values = horses.map(countUp);
  const others = values.filter((_, other) => other !== player);
  const average = others.reduce((sum, value) => sum + value, 0) / others.length;
  return (
    values[player] -
    WORTH.risk * countRisk(horses, player) -
    (WORTH.rivals * (average + Math.max(...others))) / 2 +
    (throwsAgain ? WORTH.extraThrow : 0)
  );
}

function countUp(places: readonly number[]): number {
  let value = (HOME + WORTH.home) * places[HOME] - WORTH.waiting * places[START];
  for (let place = START + 1; place < HOME; place++) {
    if (places[place] === 0) continue;
    value += place * places[place];
    if (places[place] >= WALL) value += WORTH.wall;
    if (isShared(place)) value += WORTH.station * places[place];
  }
  return value;
}

/** Chance that a throw covers exactly this distance with one, two or all three dice */
const REACH = measureReach();
const FURTHEST_REACH = DICE * 6;

function measureReach(): number[] {
  const reach = Array<number>(DICE * 6 + 1).fill(0);
  const faces = [1, 2, 3, 4, 5, 6];
  const throws = faces.flatMap(a => faces.flatMap(b => faces.map(c => [a, b, c])));
  for (const [a, b, c] of throws) {
    new Set([a, b, c, a + b, a + c, b + c, a + b + c]).forEach(steps => {
      reach[steps] += 1 / throws.length;
    });
  }
  return reach;
}

/** Steps this player can expect to lose before the next turn. Walls in between are ignored. */
function countRisk(horses: Horses, player: number): number {
  let lost = 0;
  horses[player].forEach((count, place) => {
    if (count === 0 || count >= WALL || isShared(place)) return;
    let isMissed = 1;
    horses.forEach((places, other) => {
      if (other === player) return;
      for (let from = Math.max(START, place - FURTHEST_REACH); from < place; from++) {
        if (places[from] > 0) isMissed *= 1 - REACH[place - from];
      }
    });
    lost += (1 - isMissed) * (place + WORTH.waiting);
  });
  return lost;
}
