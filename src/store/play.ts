/**
 * One game between whoever sits at the table, whatever the game is
 */

import type { AnyGame } from '../games';
import type { SideColor } from '../games/types';
import { Change, applyChanges, findChanges } from './jsonChanges';
import { Player, Seat, computersIn, isComputer, ownPlayer, playsHere, readPlayers } from './seats';

export interface Step {
  player: number;
  /** Null on phones that may not know: what somebody else prepared in secret */
  action: unknown;
  /** The position it was played in */
  before: unknown;
}

export interface Play {
  /** Changes with every new game */
  id: number;
  gameId: string;
  /** In the order of play; the person holding the phone is player 0 */
  seats: Player[];
  state: unknown;
  /** Oldest first */
  steps: Step[];
}

/** A decided game in the list of past games */
export interface PastPlay {
  id: string;
  /** Milliseconds since 1970 */
  endedAt: number;
  gameId: string;
  /** Of the game's positions */
  version: number;
  seats: Player[];
  /** Side of the person this phone belongs to, unless people shared it */
  ownColor: SideColor | null;
  /** For that person, or simply whether somebody won */
  outcome: 'win' | 'loss' | 'draw';
  winnerColor: SideColor | null;
}

/** People who share this phone */
export const peopleIn = (seats: Player[]): number[] =>
  seats.flatMap((seat, player) => (playsHere(seat) ? [player] : []));

/** Whether a game can no longer be won by anyone but the computers */
export const areAllOut = (game: AnyGame, { seats, state }: Play): boolean =>
  computersIn(seats).length > 0 &&
  peopleIn(seats).every(player => game.engine.isOut(state, player));

/** The person whose turn it is; when several prepare at once, they take turns on this phone */
export function findPersonToAct(game: AnyGame, { seats, state }: Play): number | null {
  const acting = game.engine.playersToAct(state);
  return peopleIn(seats).find(player => acting.includes(player)) ?? null;
}

export function findComputerToAct(game: AnyGame, { seats, state }: Play): number | null {
  return game.engine.playersToAct(state).find(player => isComputer(seats[player])) ?? null;
}

/**
 * Where undo goes back to: the last time a person was about to play. Returns -1 when there is
 * nothing to undo, or when something was shown since, because nobody can forget what they saw.
 */
export function findUndoStep(game: AnyGame, play: Play): number {
  const { engine } = game;
  const { seats, steps, state } = play;
  if (engine.result(state) || areAllOut(game, play)) return -1;
  let index = steps.length - 1;
  while (index >= 0 && isComputer(seats[steps[index].player])) index--;
  if (index < 0) return -1;
  const wasShown = steps.slice(index).some(step => engine.revealed(step.before, step.action));
  return wasShown ? -1 : index;
}

/** Whether a step was part of what everybody prepares at once, which is nobody else's business */
export function isPrepared(game: AnyGame, steps: Step[], i: number): boolean {
  const actingAt = (index: number) =>
    index < 0 ? [] : game.engine.playersToAct(steps[index].before);
  // The last one to be ready acts alone, but was already asked to before
  return (
    actingAt(i).length > 1 ||
    (actingAt(i - 1).length > 1 && actingAt(i - 1).includes(steps[i].player))
  );
}

/** What one player on another phone may see of a game. Once it is decided, that is everything. */
export function showPlayTo(game: AnyGame, play: Play, player: number): Play {
  const { engine } = game;
  if (engine.result(play.state)) return play;
  return {
    ...play,
    state: engine.viewFor(play.state, player),
    steps: play.steps.map((step, i) => ({
      player: step.player,
      action: step.player !== player && isPrepared(game, play.steps, i) ? null : step.action,
      before: engine.viewFor(step.before, player),
    })),
  };
}

/**
 * Whether an action chosen after so many steps still fits: nothing has happened since, or only
 * that others got ready while this player was preparing too.
 */
export const isTimely = (game: AnyGame, { steps }: Play, player: number, turn: number): boolean =>
  turn <= steps.length &&
  steps
    .slice(turn)
    .every(
      (step, i) =>
        step.player !== player &&
        isPrepared(game, steps, turn + i) &&
        game.engine.playersToAct(steps[turn].before).includes(player)
    );

/**
 * What another phone sent in place of an action, which can be anything: the legal action it says,
 * or null. Only while preparing, where not every choice is listed, the game has to check it.
 */
export function readSentAction(
  game: AnyGame,
  { state, steps }: Pick<Play, 'state' | 'steps'>,
  player: number,
  sent: unknown
): unknown {
  const { engine } = game;
  if (engine.isAllowed) return engine.isAllowed(state, player, sent) ? sent : null;
  const legal = engine
    .legalActions(state, player)
    .find(action => findChanges(action, sent).length === 0);
  if (legal !== undefined) return legal;
  if (!isPrepared(game, [...steps, { player, action: sent, before: state }], steps.length)) {
    return null;
  }
  try {
    engine.apply(state, player, sent);
    return sent;
  } catch {
    return null;
  }
}

/** The latest actions, newest first: everybody else's since a person here played, or theirs */
export function findRecent(game: AnyGame, { seats, steps }: Play): Step[] {
  const recent: Step[] = [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i];
    if (recent.some(({ player }) => player === step.player)) break;
    if (recent.length > 0 && playsHere(seats[step.player])) break;
    if (isPrepared(game, steps, i)) break;
    recent.push(step);
  }
  return recent;
}

/** For the list of past games */
export function summarizePlay(
  game: AnyGame,
  { seats, state }: Play,
  id: string,
  endedAt: number
): PastPlay {
  const { engine } = game;
  const winner = engine.result(state)?.winner ?? null;
  const own = ownPlayer(seats);
  const isLost = own !== null && engine.isOut(state, own);
  const colorOf = (player: number | null) =>
    player === null ? null : game.describePlayer(state, player).color;
  return {
    id,
    endedAt,
    gameId: game.id,
    version: game.version,
    seats,
    ownColor: colorOf(own),
    outcome: isLost
      ? 'loss'
      : winner === null
        ? 'draw'
        : own === null || own === winner
          ? 'win'
          : 'loss',
    winnerColor: colorOf(winner),
  };
}

/** Raise when the text below changes */
const VERSION = 1;

interface SavedPlay {
  version: number;
  gameId: string;
  gameVersion: number;
  seats: Player[];
  start: unknown;
  steps: { player: number; action: unknown; changes: Change[] }[];
}

/**
 * A game as its first position and what every action changed. Reading it back never asks the
 * rules, so a game keeps its course when they change later.
 */
export function playToText(game: AnyGame, { seats, state, steps }: Play): string {
  const after = (i: number) => (i + 1 < steps.length ? steps[i + 1].before : state);
  const saved: SavedPlay = {
    version: VERSION,
    gameId: game.id,
    gameVersion: game.version,
    seats,
    start: steps.length > 0 ? steps[0].before : state,
    steps: steps.map(({ player, action, before }, i) => ({
      player,
      action,
      changes: findChanges(before, after(i)),
    })),
  };
  return JSON.stringify(saved);
}

/** Null when the text is damaged, or written for positions this version cannot show */
export function textToPlay(game: AnyGame, text: string | null, id: number): Play | null {
  try {
    const saved: SavedPlay | null = JSON.parse(text ?? 'null');
    const seats = readPlayers(saved?.seats, null);
    if (!saved || !seats || saved.version !== VERSION) return null;
    if (saved.gameId !== game.id || saved.gameVersion !== game.version) return null;
    if (!(game.playerCounts as number[]).includes(seats.length)) return null;

    let state = saved.start;
    const steps = saved.steps.map(({ player, action, changes }) => {
      const before = state;
      state = applyChanges(before, changes);
      return { player, action, before };
    });
    // Whether the game can make anything of it
    seats.forEach((_, player) => game.describePlayer(state, player));
    game.engine.playersToAct(state);
    return { id, gameId: game.id, seats, state, steps };
  } catch {
    return null;
  }
}

/** Id of the board a game starts on; undefined for games that have only one */
export function variantAtTable({ variants }: AnyGame, chosen?: string): string | undefined {
  return (variants?.find(({ id }) => id === chosen) ?? variants?.[0])?.id;
}

/** The two seats beside the person that a game can start with */
export function seatsAtTable(game: AnyGame, others: Seat[] | undefined): Seat[] {
  const canBeEmpty = game.playerCounts.includes(2);
  const usual: Seat[] = ['normal', 'normal'];
  if (!others) return game.playerCounts[0] === 2 ? ['normal', 'empty'] : usual;
  return others.includes('empty') && !canBeEmpty ? usual : others;
}
