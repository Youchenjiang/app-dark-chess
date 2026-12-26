/**
 * A game told in words, for an AI that plays it move by move
 */

import type { Level } from '../../games/types';
import type { OpenEvent, OpenTurn } from '../format';
import { COLOR_NAMES, OpenGame } from '../openGame';
import { Referee } from '../referee';

/** The app's computers think as long as they do on a phone */
const THINKING_MS = 400;

const list = (lines: string[]) => lines.join('\n');

function tellEvent({ player, text, out }: OpenEvent): string {
  const fallen = out ? `，${out.map(p => `${p} 號`).join('、')}出局` : '';
  return `${player} 號：${text}${fallen}`;
}

function tellEnd({ result, you }: OpenTurn): string {
  const { winner, reason } = result!;
  const who = winner === null ? '和棋' : winner === you ? '你贏了' : `${winner} 號贏了`;
  return `這一局結束：${who}。${reason}。`;
}

/** Face-down pieces are all alike, so they share a line */
function listMoves({ moves }: OpenTurn): string[] {
  const flips = moves.filter(move => move.flip !== undefined);
  const others = moves.filter(move => move.flip === undefined);
  return [
    ...others.map(({ id, text }) => `${id} ${text}`),
    ...(flips.length > 0 ? [flips.map(({ id, text }) => `${id} ${text}`).join('；')] : []),
  ];
}

/** Everything a player may know now, with every move there is */
export function tellTurn(game: OpenGame, turn: OpenTurn, board: string): string {
  const { you } = turn;
  const own = turn.sides[you].color;
  const color = own ? `（${COLOR_NAMES[own]}）` : '（還沒有顏色）';
  const parts = [`${game.name}，你是 ${you} 號${color}，共走了 ${turn.step} 步。`];
  if (turn.last.length > 0) {
    parts.push(list(['你上一步之後：', ...turn.last.map(event => `- ${tellEvent(event)}`)]));
  }
  parts.push(board);
  const isCounting = turn.countdown !== null && !turn.result;
  parts.push(
    turn.sides
      .map(({ color: side, isOut, score, pieces }, player) => {
        const name = `${player} 號${side ? COLOR_NAMES[side] : ''}`;
        return isOut ? `${name} 出局` : `${name} 棋 ${pieces}、分數 ${score}`;
      })
      .join('；') + (isCounting ? `。倒數 ${turn.countdown}，到 0 就結算` : '')
  );
  if (turn.result) parts.push(tellEnd(turn));
  else if (turn.moves.length > 0) {
    parts.push(list(['能走的（編號 走法）：', ...listMoves(turn)]));
  }
  return parts.join('\n\n');
}

/** A seat at a game, here or on a phone */
export interface Seat {
  readonly game: OpenGame;
  readonly players: number;
  turn(): OpenTurn;
  look(): string;
  /** Rejects with a Foul, and changes nothing, when the answer is not a legal move */
  play(answer: unknown): Promise<string>;
}

export class Table implements Seat {
  private readonly referee: Referee;

  constructor(
    readonly game: OpenGame,
    readonly players: number,
    readonly level: Level,
    readonly seat: number,
    random: () => number = Math.random
  ) {
    this.referee = new Referee(game, players, random);
    this.letComputersPlay();
  }

  turn(): OpenTurn {
    return this.referee.turnFor(this.seat);
  }

  look(): string {
    return tellTurn(this.game, this.turn(), this.referee.draw(this.seat));
  }

  async play(answer: unknown): Promise<string> {
    this.referee.answer(this.seat, answer);
    this.letComputersPlay();
    return this.look();
  }

  private letComputersPlay(): void {
    const { referee, seat, level } = this;
    for (let player = referee.toAct; player !== null && player !== seat; player = referee.toAct) {
      referee.playComputer(player, level, THINKING_MS);
    }
  }
}
