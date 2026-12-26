/**
 * A seat in a room that a phone opened on the same Wi-Fi: the person there plays against
 * whoever sits here. The phone holds the game and sends only what this seat may see.
 */

import net from 'net';
import { networkInterfaces } from 'os';
import { Network, createNetwork } from '../../net/network';
import { JoinedRoom, RoomEnd, SeatState, joinRoom } from '../../net/room';
import { toAddress } from '../../net/roomNumber';
import type { OpenEvent, OpenTurn } from '../format';
import { rulesOf } from '../guide';
import type { OpenGame } from '../openGame';
import { Foul, createLookingTurn, readAnswer } from '../referee';
import { DIALECTS, Dialect, News } from './roomNews';
import { Seat, tellTurn } from './table';

/** How long an answer waits for the others. Some clients give up on a tool after a minute. */
export const PATIENCE_MS = 40000;

/** The same network, with a greeting that names another room version */
const speaking = (network: Network, version: number): Network => ({
  ...network,
  async connect(host, port) {
    const socket = await network.connect(host, port);
    const write = socket.write.bind(socket);
    socket.write = (line, encoding) => {
      const message = JSON.parse(line);
      const isGreeting = message.t === 'hello';
      return write(isGreeting ? `${JSON.stringify({ ...message, version })}\n` : line, encoding);
    };
    return socket;
  },
});

/** How often an action is sent before it counts as refused */
const MOST_TRIES = 3;

const PROBLEMS: Record<RoomEnd, string> = {
  'not-found': '找不到這個房間。確認手機停在等人的畫面，兩邊在同一個 Wi-Fi，也可以改用完整位址',
  version: '手機上的 App 和這個程式版本不合，請把兩邊都換成最新版',
  full: '房間已經滿了',
  closed: '手機把房間關了',
};

const nodeNetwork = createNetwork(net, async () => null);

const HOME = /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./;

/** Addresses of this computer, home networks first; a room number is meant for one of them */
function listOwnAddresses(): string[] {
  const addresses = Object.values(networkInterfaces())
    .flatMap(all => all ?? [])
    .filter(({ family, internal }) => family === 'IPv4' && !internal)
    .map(({ address }) => address);
  return addresses.sort((a, b) => Number(HOME.test(b)) - Number(HOME.test(a)));
}

interface Options {
  network?: Network;
  port?: number;
  patienceMs?: number;
}

export class RoomSeat implements Seat {
  private room: JoinedRoom | null = null;
  private about: Record<string, unknown> = {};
  /** The latest from the phone, with the last position at the end */
  private now: News | null = null;
  private news: OpenEvent[] = [];
  /** What we played and have not seen happen yet */
  private sent: { action: unknown; tries: number } | null = null;
  private seats: SeatState[] = [];
  private isCut = false;
  private end: RoomEnd | null = null;
  private hasToldRules = false;
  private listeners: (() => void)[] = [];

  private constructor(
    private readonly dialect: Dialect,
    private readonly patienceMs: number
  ) {}

  /** `typed` is the room number that the phone shows, or a whole address */
  static async join(typed: string, options: Options = {}): Promise<RoomSeat> {
    const own = listOwnAddresses();
    const addresses = (own.length > 0 ? own : [null])
      .map(address => toAddress(typed, address))
      .filter((address): address is string => address !== null);
    if (addresses.length === 0) throw new Foul('看不懂房號，請輸入手機上的數字，或完整位址');

    let problem: RoomEnd = 'not-found';
    for (const address of new Set(addresses)) {
      for (const dialect of DIALECTS) {
        const seat = new RoomSeat(dialect, options.patienceMs ?? PATIENCE_MS);
        const network = speaking(options.network ?? nodeNetwork, dialect.version);
        const failure = await seat.enter(address, network, options.port);
        if (failure === null) return seat;
        problem = failure;
        if (problem !== 'version') break;
      }
      if (problem !== 'not-found') break;
    }
    throw new Foul(PROBLEMS[problem]);
  }

  private enter(address: string, network: Network, port?: number): Promise<RoomEnd | null> {
    return new Promise(resolve => {
      this.room = joinRoom({
        network,
        address,
        port,
        onWelcome: ({ about }) => {
          this.about = (about ?? {}) as Record<string, unknown>;
          this.isCut = false;
          if (!this.dialect.isKnown(this.about)) {
            this.giveUp();
            resolve('version');
            return;
          }
          resolve(null);
          this.tell();
        },
        onSeats: seats => {
          this.seats = seats;
          this.tell();
        },
        onMessage: data => this.receive((data ?? {}) as Record<string, unknown>),
        onLost: () => {
          this.isCut = true;
          this.tell();
        },
        onEnd: reason => {
          this.end = reason;
          resolve(reason);
          this.tell();
        },
      });
    });
  }

  /** The phone speaks of something this program does not know */
  private giveUp(): void {
    this.end = 'version';
    this.leave();
    this.tell();
  }

  private receive(message: Record<string, unknown>): void {
    const isWhole = message.isWhole === true;
    const now = this.dialect.read(message, this.about);
    if (!now) {
      if (isWhole) this.giveUp();
      return;
    }
    const { game, you, positions, actions, step, number } = now;
    const isNew = number !== this.now?.number;
    const known = isNew ? 0 : this.now!.step;
    const first = step - actions.length;
    if (!isWhole && (isNew || first !== known)) {
      this.room?.send({ kind: 'sync' }); // Something was missed
      return;
    }

    if (isNew) {
      this.news = [];
      this.sent = null;
    }
    actions.forEach(({ player, action }, i) => {
      if (first + i < known) return;
      if (player === you) {
        this.sent = null;
        if (!game.automatic?.(positions[i])) this.news = [];
        return;
      }
      const [before, after] = [positions[i], positions[i + 1]].map(p => game.viewFor(p, you));
      const seen =
        action === null ? { text: '準備好了' } : game.describeEvent(before, after, player, action);
      this.news.push({ player, ...seen });
    });
    this.now = { ...now, positions: positions.slice(-1), actions: [] };
    this.goOn(isWhole);
    this.tell();
  }

  /** What needs no decision, and what may have got lost on the way */
  private goOn(isWhole: boolean): void {
    if (!this.isDue) return;
    const automatic = this.game.automatic?.(this.position) ?? null;
    if (automatic !== null) this.send(automatic);
    else if (this.sent && isWhole) {
      // The phone sends everything when somebody comes back, or when an action did not fit
      if (++this.sent.tries > MOST_TRIES) this.sent = null;
      else this.send(this.sent.action);
    }
  }

  private send(action: unknown): void {
    const { number, step } = this.now!;
    this.room?.send({ kind: 'action', game: number, turn: step, action });
  }

  private tell(): void {
    this.listeners.splice(0).forEach(listener => listener());
  }

  /** Wait for something to become true, but not for ever */
  private async until(isDone: () => boolean): Promise<void> {
    const deadline = Date.now() + this.patienceMs;
    while (!isDone() && this.end === null && Date.now() < deadline) {
      await new Promise<void>(resolve => {
        const timer = setTimeout(resolve, deadline - Date.now());
        this.listeners.push(() => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
  }

  private get latest(): News {
    if (!this.now) throw new Foul(this.end ? PROBLEMS[this.end] : '手機那邊還沒開始');
    return this.now;
  }
  private get position(): unknown {
    return this.latest.positions[0];
  }
  private get view(): unknown {
    return this.game.viewFor(this.position, this.latest.you);
  }
  /** Whether the game waits for us, be it only for the dice */
  private get isDue(): boolean {
    return (
      this.now !== null &&
      !this.isOver &&
      this.game.playersToAct(this.position).includes(this.now.you)
    );
  }

  get game(): OpenGame {
    return this.latest.game;
  }
  get players(): number {
    return this.latest.phones.length;
  }
  get isOver(): boolean {
    return this.now !== null && this.game.result(this.position) !== null;
  }
  get isOurTurn(): boolean {
    return this.isDue && !this.isCut && !this.sent && !this.game.automatic?.(this.position);
  }
  /** The room is gone, and why */
  get problem(): string | null {
    return this.end && PROBLEMS[this.end];
  }

  turn(): OpenTurn {
    const { game, players, view, latest, news } = this;
    const turn = createLookingTurn(game, players, view, latest.you, latest.step, news);
    return JSON.parse(JSON.stringify(turn));
  }

  look(): string {
    if (!this.now) return this.end ? PROBLEMS[this.end] : this.tellWaiting();
    const { you, phones } = this.now;
    const parts = [tellTurn(this.game, this.turn(), this.game.draw(this.view, you))];
    if (!this.hasToldRules) parts.unshift(`規則：\n${rulesOf(this.game, this.players)}`);
    this.hasToldRules = true;
    const away = phones.flatMap((phone, player) =>
      (this.seats[phone] ?? 'here') === 'here' ? [] : [`${player} 號`]
    );
    if (this.isOver) parts.push('想再下一局就用 play_again，不下了就用 leave_room。');
    else if (this.end) parts.push(`${PROBLEMS[this.end]}，這一局不能再下了。`);
    else if (this.isCut) parts.push('和手機斷線了，正在重連，用 wait 等一下。');
    else if (away.length > 0) parts.push(`${away.join('、')}暫時離開，用 wait 等一下。`);
    else if (!this.isOurTurn) parts.push('別人還在想，用 wait 等一下。');
    return parts.join('\n\n');
  }

  private tellWaiting(): string {
    const missing = this.seats.filter(seat => seat !== 'here').length;
    const who = missing > 0 ? `還要等 ${missing} 支手機進來` : '手機那邊還沒開始';
    return `進房間了，${who}，用 wait 等一下。`;
  }

  /** Until it is our turn, or there is nothing more to wait for */
  async wait(): Promise<string> {
    await this.until(() => this.isOurTurn || this.isOver);
    return this.look();
  }

  async play(answer: unknown): Promise<string> {
    if (!this.now || this.isOver || this.end || this.isCut) throw new Foul(this.look());
    if (!this.isOurTurn) throw new Foul('還沒輪到你');
    const { number, you } = this.latest;
    const action = readAnswer(this.game, this.view, you, answer);
    this.sent = { action, tries: 1 };
    this.send(action);
    await this.until(() => this.sent === null || this.now!.number !== number);
    return this.wait();
  }

  async again(): Promise<string> {
    if (!this.isOver) throw new Foul('這一局還沒下完');
    const last = this.latest.number;
    this.room!.send({ kind: 'again', game: last });
    await this.until(() => this.now!.number > last);
    if (this.now!.number === last) {
      return this.end ? PROBLEMS[this.end] : '別人還沒說要再下一局。';
    }
    return this.wait();
  }

  leave(): void {
    this.room?.leave();
    this.end ??= 'closed';
  }
}
