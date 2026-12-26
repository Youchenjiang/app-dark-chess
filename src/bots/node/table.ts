/**
 * A game told in words, for an AI that plays it move by move
 */

import type { Level } from '../../games/types';
import type { OpenEvent, OpenTurn } from '../format';
import type { OpenGame } from '../openGame';
import { Referee } from '../referee';

/** The app's computers think as long as they do on a phone */
const THINKING_MS = 400;

const COLOR_WORDS = { red: '紅', green: '綠', black: '黑' };

const list = (lines: string[]) => lines.join('\n');

export class Table {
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

  /** Everything this player may know now, with every move there is */
  look(): string {
    const turn = this.turn();
    const { seat } = this;
    const own = turn.sides[seat].color;
    const parts = [
      `${this.game.name}，你是 ${seat} 號${own ? `（${COLOR_WORDS[own]}）` : '（還沒有顏色）'}，共走了 ${turn.step} 步。`,
    ];
    if (turn.last.length > 0) {
      parts.push(list(['你上一步之後：', ...turn.last.map(event => `- ${this.tell(event)}`)]));
    }
    parts.push(this.referee.draw(seat));
    parts.push(
      turn.sides
        .map(({ color, isOut, score, pieces }, player) => {
          const name = `${player} 號${color ? COLOR_WORDS[color] : ''}`;
          return isOut ? `${name} 出局` : `${name} 棋 ${pieces}、分數 ${score}`;
        })
        .join('；') +
        (turn.countdown === null || turn.result ? '' : `。再 ${turn.countdown} 步比分數`)
    );
    if (turn.result) parts.push(this.end(turn));
    else parts.push(list(['能走的（編號 走法）：', ...this.listMoves(turn)]));
    return parts.join('\n\n');
  }

  /** Throws a Foul, and changes nothing, when the answer is not a legal move */
  play(answer: unknown): string {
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

  private tell({ player, text, out }: OpenEvent): string {
    const fallen = out ? `，${out.map(p => `${p} 號`).join('、')}出局` : '';
    return `${player} 號：${text}${fallen}`;
  }

  private end({ result }: OpenTurn): string {
    const { winner, reason } = result!;
    const who = winner === null ? '和棋' : winner === this.seat ? '你贏了' : `${winner} 號贏了`;
    return `這一局結束：${who}。${reason}。`;
  }

  /** Face-down pieces are all alike, so they share a line */
  private listMoves({ moves }: OpenTurn): string[] {
    const flips = moves.filter(move => move.flip !== undefined);
    const others = moves.filter(move => move.flip === undefined);
    return [
      ...others.map(({ id, text }) => `${id} ${text}`),
      ...(flips.length > 0 ? [flips.map(({ id, text }) => `${id} ${text}`).join('；')] : []),
    ];
  }
}
