/**
 * The computer tries shots out before it takes one, as a person does in their head, and its hand
 * is not quite steady: the easier the level, the more it shakes and the less it tries.
 */

import type { Level, ThinkingOptions } from '../types';
import {
  ARENA,
  Action,
  State,
  countPieces,
  engine,
  isAllowed,
  isFenced,
  isPreparing,
  playerCountOf,
} from './engine';
import { FLIGHT_LENGTH, FRICTION, FULL_PULL, Shot, Spot, simulate } from './physics';
import { BEST_TEAMS, CIRCLES, TEAMS, Team, countKind } from './places';
import { CATAPULT, MOST_OF_A_KIND, SIZE, UNITS, ownerOf } from './units';

interface Skill {
  /** Shots it thinks through */
  tries: number;
  /** How far off the way and the strength usually are, as a part */
  shake: number;
  /** The best few are tried again with a shaking hand */
  retries: number;
}
const SKILLS: Record<Level, Skill> = {
  easy: { tries: 4, shake: 0.2, retries: 0 },
  normal: { tries: 20, shake: 0.08, retries: 0 },
  hard: { tries: 400, shake: 0.014, retries: 8 },
};
const RETRY_SHOTS = 4;

/** What a piece is worth to its side */
const WORTH = [1.35, 1.1, 1.2, 1.3, 0.8];

/** Around 0, mostly within -1 to 1 */
const shake = (random: () => number) => (random() + random() + random() - 1.5) * 1.4;

/** A shot in whole numbers, as strong as allowed at most */
function toAction(piece: number, dx: number, dy: number): Shot {
  const length = Math.sqrt(dx * dx + dy * dy);
  const part = Math.min(1, (FULL_PULL - 1) / length);
  return { piece, dx: Math.round(dx * part) + 0, dy: Math.round(dy * part) + 0 };
}

function shaken({ piece, dx, dy }: Shot, amount: number, random: () => number): Shot {
  const turn = shake(random) * amount;
  const strength = 1 + shake(random) * amount;
  return toAction(piece, (dx - dy * turn) * strength, (dy + dx * turn) * strength);
}

/** Shots worth a thought: at every rival from several sides, and back towards the middle */
function findShots(state: State, player: number): Shot[] {
  const shots: Shot[] = [];
  Array.from({ length: SIZE }, (_, i) => player * SIZE + i).forEach(piece => {
    const kind = state.kinds[piece];
    const unit = UNITS[kind];
    const spot = state.spots[piece];
    if (!spot) return;
    const [x, y] = spot;
    const aim = (tx: number, ty: number, strength: number) => {
      const length = Math.sqrt((tx - x) ** 2 + (ty - y) ** 2);
      if (length < 1) return;
      shots.push(toAction(piece, ((tx - x) / length) * strength, ((ty - y) / length) * strength));
    };
    state.spots.forEach((target, other) => {
      if (!target || ownerOf(other) === player) return;
      const [tx, ty] = target;
      const length = Math.sqrt((tx - x) ** 2 + (ty - y) ** 2);
      if (kind === CATAPULT) {
        // Down on the inner side, so that everybody is pushed outwards
        const middle = Math.sqrt(tx * tx + ty * ty) || 1;
        [120, 230].forEach(inner => {
          const lx = tx - (tx / middle) * inner;
          const ly = ty - (ty / middle) * inner;
          const way = Math.sqrt((lx - x) ** 2 + (ly - y) ** 2);
          aim(lx, ly, (way / FLIGHT_LENGTH) * FULL_PULL);
        });
        return;
      }
      const reach = unit.radius + UNITS[state.kinds[other]].radius;
      const [sx, sy] = [-(ty - y) / length, (tx - x) / length];
      [0, -0.35, 0.35, -0.7, 0.7].forEach(side => {
        [1, 0.75, 0.5].forEach(strength =>
          aim(tx + sx * side * reach, ty + sy * side * reach, FULL_PULL * strength)
        );
      });
    });
    // Away from the edge
    const away = Math.sqrt(x * x + y * y);
    if (away > 350) {
      const way = away * 0.7;
      const part =
        kind === CATAPULT ? way / FLIGHT_LENGTH : Math.sqrt(way * 2 * FRICTION) / unit.speed;
      aim(0, 0, FULL_PULL * Math.min(1, part));
    }
  });
  return shots.filter(shot => isAllowed(state, player, shot));
}

/** From 0 in the middle to 1 at the edge, rising fast at the end */
function danger([x, y]: Spot, radius: number): number {
  const part = Math.sqrt(x * x + y * y) / radius;
  return part * part * part;
}

/** How good it is for a player that everybody ends there */
function judge(state: State, player: number, spots: (Spot | null)[]): number {
  const players = playerCountOf(state);
  const counts = Array.from({ length: players }, (_, side) => countPieces(state, side));
  // Behind the fence the edge is no danger yet, but it soon will be
  const radius = Math.min(state.radius, ARENA);
  let score = 0;
  let own = 0;
  const left = counts.map(() => 0);
  spots.forEach((spot, piece) => {
    if (!state.spots[piece]) return;
    const side = ownerOf(piece);
    const worth = WORTH[state.kinds[piece]];
    if (spot) left[side] += 1;
    const value = spot ? worth * (1 - 0.42 * danger(spot, radius)) : 0;
    // Whoever is ahead is everybody's rival
    const weight = side === player ? 1 : -(0.55 + 0.09 * counts[side]) / (players - 1) ** 0.5;
    score += value * weight;
    if (side === player && spot) own += 1;
  });
  left.forEach((count, side) => {
    if (count === 0 && counts[side] > 0) score += side === player ? -20 : 1.5;
  });
  if (own > 0 && left.every((count, side) => side === player || count === 0)) score += 50;
  return score;
}

/** Anything that is allowed, wherever there is a circle */
function anyTeam(random: () => number): Team {
  const free = CIRCLES.map((_, circle) => circle);
  const team: Team = [];
  while (team.length < SIZE) {
    const kind = Math.floor(random() * UNITS.length);
    if (countKind(team, kind) === MOST_OF_A_KIND) continue;
    team.push([free.splice(Math.floor(random() * free.length), 1)[0], kind]);
  }
  return team;
}

/** The easy one takes what comes, the others know what goes well together */
function chooseTeam(level: Level, random: () => number): Team {
  if (level === 'easy') return anyTeam(random);
  const known = level === 'hard' ? BEST_TEAMS : TEAMS;
  return known[Math.floor(random() * known.length)].map(([circle, kind]) => [circle, kind]);
}

export function chooseAction(
  view: State,
  player: number,
  level: Level,
  { random, isPastDeadline }: ThinkingOptions
): Action {
  if (isPreparing(view)) {
    return { team: chooseTeam(level, random) };
  }
  const { tries, shake: amount, retries } = SKILLS[level];
  const ground = { radius: view.radius, isFenced: isFenced(view) };
  const valueOf = (shot: Shot) =>
    judge(view, player, simulate(view.spots, view.kinds, shot, ground).spots);

  const found = findShots(view, player);
  const shots = found.length > 0 ? found : (engine.legalActions(view, player) as Shot[]);
  for (let i = shots.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shots[i], shots[j]] = [shots[j], shots[i]];
  }

  let tried: { shot: Shot; value: number }[] = [];
  for (const shot of shots.slice(0, tries)) {
    if (tried.length > 0 && isPastDeadline()) break;
    tried.push({ shot, value: valueOf(shot) });
  }
  tried.sort((a, b) => b.value - a.value);

  // A shot that only works when it is exact is not a good one
  if (retries > 0) {
    tried = tried.slice(0, retries).map(({ shot, value }) => {
      let sum = value;
      let times = 1;
      for (; times <= RETRY_SHOTS && !isPastDeadline(); times++) {
        sum += valueOf(shaken(shot, amount * 1.5, random));
      }
      return { shot, value: sum / times };
    });
    tried.sort((a, b) => b.value - a.value);
  }
  const best = tried[0].shot;
  const taken = shaken(best, amount, random);
  return isAllowed(view, player, taken) ? taken : best;
}
