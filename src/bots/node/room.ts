/**
 * A seat in a room that a phone opened on the same Wi-Fi: the person there plays against
 * whoever sits here. The phone holds the game and sends only what everybody may see.
 */

import net from 'net';
import { networkInterfaces } from 'os';
import { Network, createNetwork } from '../../net/network';
import { JoinedRoom, ROOM_VERSION, RoomEnd, SeatState, joinRoom } from '../../net/room';
import { toAddress } from '../../net/roomNumber';
import { textToGame } from '../../store/pastGames';
import type { Match } from '../../core/types';
import type { OpenEvent, OpenTurn } from '../format';
import { DarkState, QUIET_RULE, classic, fromPublic } from '../games/darkChess';
import type { OpenGame } from '../openGame';
import { Foul, createLookingTurn, readAnswer } from '../referee';
import { Seat, tellTurn } from './table';

/** How long an answer waits for the person. Some clients give up on a tool after a minute. */
export const PATIENCE_MS = 40000;

/** The phone says when a game is over */
const GAME: OpenGame<DarkState> = { ...classic, mostSteps: Infinity };
/** Room version 1: the app up to test version 3, where a quiet game goes on for ever */
const OLD_GAME: OpenGame<DarkState> = {
  ...GAME,
  rules: players => classic.rules(players).filter(rule => rule !== QUIET_RULE),
};

/**
 * Room versions this can join, the present one first: a phone that knows about versions shows
 * its owner when somebody with another one knocks.
 */
const VERSIONS = [
  { version: ROOM_VERSION, game: GAME },
  { version: 1, game: OLD_GAME },
];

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
  readonly players = 2;

  private room: JoinedRoom | null = null;
  private seat = 1;
  private gameNumber = 0;
  private match: Match | null = null;
  private news: OpenEvent[] = [];
  private seats: SeatState[] = [];
  private isCut = false;
  private end: RoomEnd | null = null;
  private listeners: (() => void)[] = [];

  private constructor(
    readonly game: OpenGame<DarkState>,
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
      for (const { version, game } of VERSIONS) {
        const seat = new RoomSeat(game, options.patienceMs ?? PATIENCE_MS);
        const network = speaking(options.network ?? nodeNetwork, version);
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
        onWelcome: ({ seat, about }) => {
          this.seat = seat;
          this.isCut = false;
          if ((about as { modeId?: unknown } | null)?.modeId !== this.game.id) {
            this.leave();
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
        onMessage: data => this.receive(data),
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

  private receive(data: unknown): void {
    const { game, text, isWhole } = (data ?? {}) as Record<string, unknown>;
    const sent = typeof text === 'string' ? textToGame(text) : null;
    if (!sent || typeof game !== 'number' || sent.match.mode.id !== this.game.id) return;

    const isNew = game !== this.gameNumber;
    const known = isNew ? -1 : (this.match?.turnCount ?? 0);
    const positions = [...sent.history, sent.match];
    if (!isWhole && (isNew || positions[0].turnCount !== known)) {
      this.room?.send({ kind: 'sync' }); // Something was missed
      return;
    }
    if (isNew) this.news = [];
    positions.slice(1).forEach((after, i) => {
      if ((after.turnCount ?? 0) > known) this.addNews(positions[i], after);
    });
    this.gameNumber = game;
    this.match = sent.match;
    this.tell();
  }

  private addNews(before: Match, after: Match): void {
    const { type, playerIndex: player, fromIndex, toIndex } = after.lastAction!;
    if (player === this.seat) {
      this.news = [];
      return;
    }
    const action = type === 'flip' ? { type, pieceIndex: fromIndex } : { type, fromIndex, toIndex };
    const [first, second] = [before, after].map(fromPublic);
    this.news.push({ player, ...this.game.describeEvent(first, second, player, action) });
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

  get isOver(): boolean {
    return this.match?.status === 'ended';
  }
  get isOurTurn(): boolean {
    return this.match !== null && !this.isOver && this.match.currentPlayerIndex === this.seat;
  }
  /** The room is gone, and why */
  get problem(): string | null {
    return this.end && PROBLEMS[this.end];
  }

  private get view(): DarkState {
    if (!this.match) throw new Foul(this.end ? PROBLEMS[this.end] : '手機那邊還沒開始');
    return this.game.viewFor(fromPublic(this.match), this.seat);
  }

  turn(): OpenTurn {
    const { view, seat, news } = this;
    const turn = createLookingTurn(this.game, 2, view, seat, this.match!.turnCount ?? 0, news);
    return JSON.parse(JSON.stringify(turn));
  }

  look(): string {
    if (!this.match) return this.end ? PROBLEMS[this.end] : '進房間了，手機那邊還沒開始。';
    const parts = [tellTurn(this.game, this.turn(), this.game.draw(this.view, this.seat))];
    if (this.isOver) parts.push('想再下一局就用 play_again，不下了就用 leave_room。');
    else if (this.end) parts.push(`${PROBLEMS[this.end]}，這一局不能再下了。`);
    else if (this.isCut) parts.push('和手機斷線了，正在重連，用 wait 等一下。');
    else if (this.seats.includes('away')) parts.push('對方暫時離開，用 wait 等一下。');
    else if (!this.isOurTurn) parts.push('對方還在想，用 wait 等一下。');
    return parts.join('\n\n');
  }

  /** Until it is our turn, or there is nothing more to wait for */
  async wait(): Promise<string> {
    await this.until(() => this.isOurTurn || this.isOver);
    return this.look();
  }

  async play(answer: unknown): Promise<string> {
    if (!this.isOurTurn) throw new Foul(this.match && !this.isOver ? '還沒輪到你' : this.look());
    if (this.end || this.isCut) throw new Foul(this.look());
    const action = readAnswer(this.game, this.view, this.seat, answer);
    const turn = this.match!.turnCount ?? 0;
    this.room!.send({ kind: 'action', game: this.gameNumber, turn, action });
    await this.until(() => (this.match!.turnCount ?? 0) > turn);
    return this.wait();
  }

  async again(): Promise<string> {
    if (!this.isOver) throw new Foul('這一局還沒下完');
    const last = this.gameNumber;
    this.room!.send({ kind: 'again', game: last });
    await this.until(() => this.gameNumber > last);
    if (this.gameNumber === last) return this.end ? PROBLEMS[this.end] : '對方還沒說要再下一局。';
    return this.wait();
  }

  leave(): void {
    this.room?.leave();
    this.end ??= 'closed';
  }
}
