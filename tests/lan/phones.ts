/**
 * Phones on one network, as programs that only share sockets. What goes between them is read and
 * cut on the way.
 */

import { ChildProcess, spawn } from 'child_process';
import net from 'net';
import path from 'path';
import type { Match, Piece } from '../../src/core/types';
import type { Play } from '../../src/store/play';

interface Shown {
  online: {
    stage: string;
    problem: string | null;
    seats: string[];
    isCut: boolean;
    isOver: boolean;
    wantsAgain: boolean;
  };
  game: {
    match: Match | null;
    seats: string[];
    isAsking: boolean;
    isApart: boolean;
    error: string | null;
    positions: number;
  };
  /** What is played of a game that plugs in */
  play: {
    gameId: string;
    seats: string[];
    state: any;
    turn: number;
    isAsking: boolean;
    isEnded: boolean;
  } | null;
  pastGames: number;
}

export class Phone {
  last: Shown | null = null;
  ticket: Record<string, string> = {};
  history: unknown = null;
  problems = '';
  private isReady = false;
  private rest = '';
  private readonly child: ChildProcess;

  constructor(env: Record<string, string>) {
    this.child = spawn(process.execPath, [path.join(__dirname, 'player.js')], {
      env: { ...process.env, ...env },
      stdio: 'pipe',
    });
    this.child.stdout!.setEncoding('utf8');
    this.child.stderr!.on('data', chunk => (this.problems += chunk));
    this.child.stdout!.on('data', chunk => {
      const lines = (this.rest + chunk).split('\n');
      this.rest = lines.pop()!;
      lines.forEach(line => {
        const said = JSON.parse(line);
        if (said.isReady) this.isReady = true;
        else if (said.ticket) this.ticket = said.ticket;
        else if (said.history) this.history = said.history;
        else this.last = said;
      });
    });
    phones.push(this);
  }

  async tell(order: { do: string } & Record<string, unknown>) {
    await until(() => this.isReady || this.problems !== '');
    this.child.stdin!.write(`${JSON.stringify(order)}\n`);
  }
  /** Every position of a game of dark chess, or a whole game that plugs in */
  async everything<T extends Match[] | Play = Match[]>(): Promise<T> {
    this.history = null;
    await this.tell({ do: 'history' });
    await until(() => this.history !== null);
    return this.history as T;
  }
  /** Like an app in the background: it neither says nor hears anything, but is still there */
  freeze(isFrozen: boolean) {
    this.child.kill(isFrozen ? 'SIGSTOP' : 'SIGCONT');
  }
  kill() {
    this.child.kill('SIGKILL');
  }
  get turn() {
    return this.last?.play?.turn ?? this.last?.game.match?.turnCount ?? 0;
  }
  get seats() {
    return this.last?.play?.seats ?? this.last?.game.seats ?? [];
  }
  get isPlaying() {
    const { online, play, game } = this.last ?? {};
    return online?.stage === 'playing' && Boolean(play ?? game?.isApart);
  }
}

/** Between the guest and the host: remembers what passes, and can cut or swallow it */
export class Wire {
  heard = '';
  isDead = false;
  isBlocked = false;
  private readonly sockets = new Set<net.Socket>();
  private readonly server: net.Server;

  constructor(port: number, target: number) {
    this.server = net.createServer(guest => {
      if (this.isBlocked) return void guest.destroy();
      const host = net.createConnection({ host: '127.0.0.1', port: target });
      const link = (from: net.Socket, to: net.Socket, isFromHost: boolean) => {
        this.sockets.add(from);
        from.on('error', () => {});
        from.on('close', () => {
          this.sockets.delete(from);
          to.destroy();
        });
        from.on('data', chunk => {
          if (this.isDead) return;
          if (isFromHost) this.heard += chunk;
          to.write(chunk);
        });
      };
      link(guest, host, false);
      link(host, guest, true);
    });
    this.server.listen(port, '127.0.0.1');
    wires.push(this);
  }
  cut() {
    this.sockets.forEach(socket => socket.destroy());
  }
  close() {
    this.server.close();
    this.cut();
  }
}

const phones: Phone[] = [];
const wires: Wire[] = [];
export const hangUp = () => {
  phones.splice(0).forEach(phone => phone.kill());
  wires.splice(0).forEach(wire => wire.close());
};

export async function until(isTrue: () => unknown, ms = 20_000) {
  const end = Date.now() + ms;
  while (!isTrue()) {
    if (Date.now() > end || phones.some(({ problems }) => problems !== '')) {
      const states = phones.map(({ last, problems, turn, seats }) => {
        const { match, ...game } = { ...last?.game };
        const { isAsking, isEnded } = { ...last?.play };
        const play = { isAsking, isEnded };
        return { online: last?.online, turn, seats, status: match?.status, game, play, problems };
      });
      throw new Error(`Waited in vain: ${isTrue}\n${JSON.stringify(states, null, 1)}`);
    }
    await new Promise(resolve => setTimeout(resolve, 5));
  }
}

export const freePort = () =>
  new Promise<number>(resolve => {
    const server = net.createServer().listen(0, () => {
      const { port } = server.address() as net.AddressInfo;
      server.close(() => resolve(port));
    });
  });

export async function openRoom(
  env: Record<string, string> = {},
  gameId = 'dark-chess',
  table = ['you', 'guest']
) {
  const port = await freePort();
  const host = new Phone({ LISTEN_PORT: `${port}`, ...env });
  await host.tell({ do: 'open', gameId, table });
  await until(() => host.last?.online.stage === 'waiting');
  const wirePort = await freePort();
  return { host, wire: new Wire(wirePort, port), port, wirePort };
}

/** Two phones and dark chess, unless there is more at the table */
export async function startGame(
  env: Record<string, string> = {},
  gameId?: string,
  table?: string[]
) {
  const room = await openRoom(env, gameId, table);
  const guest = new Phone({ CONNECT_PORT: `${room.wirePort}`, ...env });
  await guest.tell({ do: 'join', typed: '1' });
  if ((table ?? []).filter(seat => seat === 'guest').length < 2) {
    await until(() => room.host.isPlaying && guest.isPlaying);
  }
  return { ...room, guest };
}

/** A room for three phones, each with a wire of its own */
export async function startWithThree(gameId: string, env: Record<string, string> = {}) {
  const first = await startGame(env, gameId, ['you', 'guest', 'guest']);
  await until(() => first.guest.last?.online.stage === 'waiting');
  const wirePort = await freePort();
  const wire = new Wire(wirePort, first.port);
  const second = new Phone({ CONNECT_PORT: `${wirePort}`, ...env });
  await second.tell({ do: 'join', typed: '1' });
  const everybody = [first.host, first.guest, second];
  await until(() => everybody.every(phone => phone.isPlaying));
  return { host: first.host, guests: [first.guest, second], wires: [first.wire, wire], everybody };
}

/** What a phone may see: nothing about pieces that are face down */
export const seen = (match: Match) => ({
  ...match,
  board: match.board.map(piece => piece && (piece.isRevealed ? piece : { id: piece.id })),
});

export const isAt = (phone: Phone, turn: number) => phone.turn >= turn || hasEnded(phone);
export const hasEnded = ({ last }: Phone) =>
  last?.play ? last.play.isEnded : last?.game.match?.status === 'ended';
export const letPlay = (phones: Phone[], isOn: boolean) =>
  Promise.all(phones.map(phone => phone.tell({ do: 'playOn', isOn })));

/** Every piece mentioned anywhere in a message */
const findPieces = (value: unknown): Piece[] => {
  if (typeof value !== 'object' || value === null) return [];
  const own = 'isRevealed' in value ? [value as Piece] : [];
  return [...own, ...Object.values(value).flatMap(findPieces)];
};

/**
 * Go through everything a guest was sent. What a piece is may only show from the turn on in
 * which it was turned over in the real games, which are given in the order they were played.
 */
export function checkNothingLeaked(heard: string, games: Match[][]) {
  const turnedOver = games.map(positions => {
    const turns = new Map<string, number>();
    positions.forEach((match, turn) => {
      const pieces = [...match.board, ...Object.values(match.capturedByFaction).flat()];
      pieces.forEach(piece => {
        if (piece?.isRevealed && !turns.has(piece.id)) turns.set(piece.id, turn);
      });
    });
    return turns;
  });
  const sent = heard
    .split('\n')
    .slice(0, -1)
    .map(text => JSON.parse(text))
    .filter(message => message.t === 'data');
  let blanks = 0;
  sent.forEach(({ data }) => {
    const text = JSON.parse(data.text);
    const turn = (text.start.turnCount ?? 0) + text.steps.length;
    findPieces(text).forEach(piece => {
      expect(piece.id).toMatch(/^piece-\d+$/);
      if ((turnedOver[data.game - 1].get(piece.id) ?? Infinity) <= turn) return;
      blanks++;
      expect(piece).toEqual({
        id: piece.id,
        type: 'Pawn',
        factionId: '',
        isRevealed: false,
        isDead: false,
      });
    });
  });
  expect(blanks).toBeGreaterThan(0);
}
