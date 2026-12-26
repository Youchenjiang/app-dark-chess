/**
 * Runs one game in which players from outside the app take part
 * Pure TypeScript - NO React dependencies
 *
 * The referee is the only one that holds the full position. A player gets an OpenTurn, made from
 * nothing but their own view, and what they answer is checked against the rules.
 */

import type { GameResult, Level } from '../games/types';
import { OpenAnswer, OpenEvent, OpenMove, OpenTurn, VERSION } from './format';
import type { OpenGame } from './openGame';

/** A mistake of a player from outside, in words they can do something with */
export class Foul extends Error {}

/** Positions the app's own computers get to see again, so they do not walk back and forth */
const RECENT_VIEWS = 12;

const MOVE_KEYS = ['from', 'to', 'die', 'flip', 'place', 'layout', 'throw'] as const;

const listMoves = (game: OpenGame, view: unknown, player: number): OpenMove[] =>
  game
    .legalActions(view, player)
    .map((action, id) => ({ id, ...game.describeMove(view, player, action) }));

/** What a player answered, as an action; throws a Foul when it is not one they may play */
export function readAnswer(
  game: OpenGame,
  view: unknown,
  player: number,
  answer: unknown
): unknown {
  const actions = game.legalActions(view, player);
  if (typeof answer === 'number') {
    if (answer in actions) return actions[answer];
    throw new Foul(`沒有第 ${answer} 個走法，這一步只有 0 到 ${actions.length - 1}`);
  }
  if (typeof answer !== 'object' || answer === null) {
    throw new Foul('沒有回答要走哪一步，請回傳 moves 裡的一個走法');
  }

  const wanted = answer as Partial<OpenMove>;
  const keys = MOVE_KEYS.filter(key => wanted[key] !== undefined);
  if (keys.length === 0) {
    if (typeof wanted.id === 'number') return readAnswer(game, view, player, wanted.id);
    throw new Foul('看不懂這個回答，請回傳 moves 裡的一個走法');
  }
  const found = listMoves(game, view, player).find(move =>
    keys.every(key => move[key] === wanted[key])
  );
  if (found) return actions[found.id];
  const own = game.readAnswer?.(wanted) ?? null;
  if (own !== null) {
    try {
      game.apply(view, player, own);
      return own;
    } catch {
      // Not the time for it
    }
  }
  const named = keys.map(key => `${key} ${String(wanted[key]).slice(0, 30)}`).join('、');
  throw new Foul(`不能這樣走：${named}`);
}

function endOf(game: OpenGame, state: unknown, step: number): GameResult | null {
  const result = game.result(state);
  if (result || step < game.mostSteps) return result;
  return { winner: null, reason: `走了 ${step} 步還沒分出勝負` };
}

/** An OpenTurn whose parts are worked out when they are asked for, because searches ask for few */
function createTurn(
  game: OpenGame,
  players: number,
  view: unknown,
  you: number,
  step: number,
  last: OpenEvent[]
): OpenTurn {
  const known: { parts?: ReturnType<OpenGame['read']>; moves?: OpenMove[] } = {};
  const parts = () => (known.parts ??= game.read(view));
  const result = endOf(game, view, step);
  return {
    version: VERSION,
    game: game.id,
    players,
    you,
    step,
    last,
    result,
    get cells() {
      return parts().cells;
    },
    get sides() {
      return parts().sides;
    },
    get countdown() {
      return parts().countdown;
    },
    get unseen() {
      return parts().unseen;
    },
    get counts() {
      return parts().counts;
    },
    get dice() {
      return parts().dice;
    },
    get attacks() {
      return parts().attacks;
    },
    get moves() {
      return (known.moves ??= result ? [] : listMoves(game, view, you));
    },
  };
}

export type LookingTurn = OpenTurn & {
  /** The turn that would follow this move: whoever is next, their moves, or the result */
  after(answer: OpenAnswer): LookingTurn;
};

/**
 * A turn that can also be tried out, for programs that run beside the rules. Only for games
 * where `canLookAhead` holds.
 */
export function createLookingTurn(
  game: OpenGame,
  players: number,
  view: unknown,
  you: number,
  step: number,
  last: OpenEvent[]
): LookingTurn {
  const turn = createTurn(game, players, view, you, step, last) as LookingTurn;
  turn.after = answer => {
    if (turn.result) throw new Foul('這一局已經結束，不能再試走');
    const action = readAnswer(game, view, you, answer);
    const move = game.describeMove(view, you, action);
    if (move.flip !== undefined) throw new Foul('蓋著的棋翻開前不知道是什麼，不能先試走');
    if (move.throw) throw new Foul('擲骰子前不知道會是多少，不能先試走');
    const next = game.apply(view, you, action);
    const event = { player: you, ...game.describeEvent(view, next, you, action) };
    const [player = you] = game.playersToAct(next);
    return createLookingTurn(game, players, next, player, step + 1, [event]);
  };
  return turn;
}

export class Referee {
  step = 0;
  /** Cells the latest move touched, for drawing */
  marks: number[] = [];
  private state: unknown;
  private readonly news: OpenEvent[][];
  private readonly history: unknown[] = [];

  constructor(
    readonly game: OpenGame,
    readonly players: number,
    private readonly random: () => number
  ) {
    this.state = game.start(players, random);
    this.news = Array.from({ length: players }, () => []);
    this.playAutomatic();
  }

  get result(): GameResult | null {
    return endOf(this.game, this.state, this.step);
  }

  /** Who plays next, or null once the game is over. Where several may, they go one by one. */
  get toAct(): number | null {
    return this.result ? null : this.game.playersToAct(this.state)[0];
  }

  viewFor(player: number): unknown {
    return this.game.viewFor(this.state, player);
  }

  /** What this player gets to see now, in plain JSON */
  turnFor(player: number): OpenTurn {
    const { game, players, step } = this;
    const last = this.news[player];
    const turn = createTurn(game, players, this.viewFor(player), player, step, last);
    return JSON.parse(JSON.stringify(turn));
  }

  newsFor(player: number): OpenEvent[] {
    return this.news[player];
  }

  draw(player: number): string {
    return this.game.draw(this.viewFor(player), player);
  }

  /** Play what a player from outside answered; throws a Foul and changes nothing if it is wrong */
  answer(player: number, answer: unknown): void {
    if (player !== this.toAct) throw new Foul(this.result ? '這一局已經結束' : '還沒輪到你');
    this.play(player, readAnswer(this.game, this.viewFor(player), player, answer));
  }

  /** Let one of the app's own computers play */
  playComputer(player: number, level: Level, milliseconds: number): void {
    const deadline = Date.now() + milliseconds;
    const action = this.game.chooseAction(this.viewFor(player), player, level, {
      random: this.random,
      isPastDeadline: () => Date.now() >= deadline,
      recent: this.history.slice(-RECENT_VIEWS).map(state => this.game.viewFor(state, player)),
    });
    this.play(player, action);
  }

  private play(player: number, action: unknown): void {
    this.news[player] = [];
    this.carryOut(player, action);
    this.playAutomatic();
  }

  /** Such as throwing dice, once or more often when a throw leads nowhere */
  private playAutomatic(): void {
    for (let player = this.toAct; player !== null; player = this.toAct) {
      const action = this.game.automatic?.(this.state) ?? null;
      if (action === null) return;
      this.carryOut(player, action);
    }
  }

  private carryOut(player: number, action: unknown): void {
    const { game, state: before } = this;
    const after = game.apply(before, player, action);
    const { from, to, flip, place } = game.describeMove(before, player, action);
    const marks = [from, to, flip, place].filter((cell): cell is number => cell !== undefined);
    if (marks.length > 0) this.marks = marks;
    for (let viewer = 0; viewer < this.players; viewer++) {
      if (viewer === player) continue;
      const seen = game.describeEvent(
        game.viewFor(before, viewer),
        game.viewFor(after, viewer),
        player,
        action
      );
      this.news[viewer].push({ player, ...seen });
    }
    this.history.push(before);
    if (this.history.length > RECENT_VIEWS) this.history.shift();
    this.state = after;
    this.step++;
  }
}
