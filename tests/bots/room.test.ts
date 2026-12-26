/**
 * A person on a phone against a program on a computer, over real connections. The phone is the
 * app without its screen, as in tests/lan.
 */

import net from 'net';
import { McpServer } from '../../src/bots/node/mcp';
import { RoomSeat } from '../../src/bots/node/room';
import type { OpenTurn } from '../../src/bots/format';
import { OPEN_GAMES } from '../../src/bots/games';
import { createInitialMatch } from '../../src/core/BoardGenerator';
import { chooseComputerAction } from '../../src/core/ComputerPlayer';
import { executeAction } from '../../src/core/GameEngine';
import { GAME_MODES } from '../../src/core/GameModes';
import { toPublicPositions, withPlainIds } from '../../src/core/PublicView';
import type { Action } from '../../src/core/types';
import { BOARD_GAMES } from '../../src/games';
import { Network, createNetwork } from '../../src/net/network';
import { ROOM_VERSION, hostRoom } from '../../src/net/room';
import { gameToText } from '../../src/store/pastGames';
import { findRoomGame } from '../../src/store/roomGames';
import {
  Phone,
  checkNothingLeaked,
  freePort,
  hangUp,
  hasEnded,
  letPlay,
  openRoom,
  until,
} from '../lan/phones';

import { choose } from './choose';

jest.setTimeout(60_000);

const network = createNetwork(net, async () => null);
const servers: McpServer[] = [];
afterEach(() => {
  servers.splice(0).forEach(server => server.close());
  hangUp();
});

function connect(port: number, patienceMs = 10_000) {
  const server = new McpServer(Math.random, { network, port, patienceMs });
  servers.push(server);
  return async (name: string, args: object = {}) => {
    const request = {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name, arguments: args },
    };
    const reply: any = await server.receive(JSON.stringify(request));
    return { text: reply.result.content[0].text as string, isError: !!reply.result.isError };
  };
}

const AT_HOME = { room: '127.0.0.1' };

async function playToTheEnd(call: ReturnType<typeof connect>, host: Phone) {
  for (let moves = 0; moves < 400; moves++) {
    const { text } = await call('wait');
    if (text.includes('這一局結束')) return text;
    const turn: OpenTurn = JSON.parse((await call('look', { json: true })).text);
    expect(turn.moves.length).toBeGreaterThan(0);
    const said = await call('play', { move: choose(turn) });
    expect(said).toMatchObject({ isError: false });
    expect(host.problems).toBe('');
  }
  throw new Error('The game did not end');
}

it('should play whole games with a phone and learn nothing that is hidden', async () => {
  const { host, wire, wirePort } = await openRoom({ SEED: '1' });
  const call = connect(wirePort);
  await host.tell({ do: 'playOn', isOn: true });
  const { text } = await call('join_room', AT_HOME);
  expect(text).toContain('經典暗棋，你是 1 號');
  expect(text).toContain('能走的');

  const end = await playToTheEnd(call, host);
  await until(() => hasEnded(host));
  const { match } = host.last!.game;
  const isOurs = match!.winner === match!.playerFactionMap[1];
  expect(end).toContain(isOurs ? '你贏了' : '0 號贏了');
  const games = [await host.everything()];

  await host.tell({ do: 'again' });
  expect((await call('play_again')).text).toContain('能走的');
  games.push(await host.everything());
  checkNothingLeaked(wire.heard, games);
});

it('should say what is going on while the person thinks', async () => {
  const { host, wirePort } = await openRoom({ SEED: '1' });
  const call = connect(wirePort, 200);
  let { text } = await call('join_room', AT_HOME);
  // The phone chooses who begins; see to it that it is the phone's turn
  if (text.includes('能走的')) ({ text } = await call('play', { move: 0 }));
  expect(text).toContain('別人還在想');
  expect(await call('play', { move: 0 })).toEqual({ text: '還沒輪到你', isError: true });
  expect((await call('play_again')).text).toBe('這一局還沒下完');

  const { board } = host.last!.game.match!;
  const pieceIndex = board.findIndex(piece => piece && !piece.isRevealed);
  await host.tell({ do: 'play', action: { type: 'flip', pieceIndex } });
  await until(() => host.last!.game.match!.currentPlayerIndex === 1);
  text = (await call('wait')).text;
  expect(text).toContain('0 號：翻');
  expect(text).toContain('能走的');
  expect(await call('play', { move: 99 })).toMatchObject({ isError: true });
});

it('should come back after a lost connection', async () => {
  const { host, wire, wirePort } = await openRoom({ SEED: '1' });
  const call = connect(wirePort);
  await host.tell({ do: 'playOn', isOn: true });
  await call('join_room', AT_HOME);
  wire.isBlocked = true;
  wire.cut();
  await until(() => host.last!.online.seats.includes('away'));
  expect((await call('look')).text).toContain('斷線');
  expect((await call('play', { move: 0 })).isError).toBe(true);
  wire.isBlocked = false;
  await until(() => !host.last!.online.seats.includes('away'));
  expect(await playToTheEnd(call, host)).toContain('這一局結束');
});

it('should leave politely, and notice when the phone does', async () => {
  const first = await openRoom();
  const call = connect(first.wirePort);
  await call('join_room', AT_HOME);
  expect((await call('leave_room')).text).toBe('離開房間了。');
  await until(() => first.host.last!.online.seats[1] === 'open');

  const second = await openRoom();
  const seat = await RoomSeat.join('127.0.0.1', { network, port: second.wirePort });
  await second.host.tell({ do: 'leave' });
  await until(() => seat.problem !== null);
  expect(await seat.wait()).toContain('手機把房間關了');
});

it('should get its seat back from a computer', async () => {
  const table = ['you', 'normal', 'guest'];
  const { host, wire, wirePort } = await openRoom({ SEED: '4' }, 'da-ma', table);
  const seat = await RoomSeat.join('127.0.0.1', { network, port: wirePort, patienceMs: 500 });
  await until(() => host.isPlaying);
  await seat.wait();
  const { you } = seat.turn();
  wire.isBlocked = true;
  wire.cut();
  await until(() => host.last!.online.seats[you] === 'away');
  await host.tell({ do: 'computer' });
  await until(() => host.seats[you] === 'normal');
  await letPlay([host], true);
  await until(() => host.turn > 20);
  expect(seat.look()).toContain('斷線');
  wire.isBlocked = false;
  await until(() => host.seats[you] === 'guest');
  await until(() => seat.turn().step > 20);
  expect(seat.turn().you).toBe(you);
  while (!seat.isOver) {
    await seat.wait();
    if (seat.isOurTurn) await seat.play(choose(seat.turn()));
  }
  await until(() => hasEnded(host));
  seat.leave();
});

/** What the app before room version 3 did for the phone that opened the room, in short */
async function openOldRoom(version: 1 | 2) {
  const refused: string[] = [];
  /** This version is let in and any other one is not, although the room beneath is today's */
  const translate = (data: unknown) => {
    const text = String(data);
    if (!text.includes('"t":"hello"')) return text;
    const isMine = text.includes(`"version":${version}`);
    if (!isMine) refused.push(text);
    return text.replace(/"version":\d+/, `"version":${isMine ? ROOM_VERSION : 99}`);
  };
  const old: Network = {
    ...network,
    listen: (port, onSocket) =>
      network.listen(port, socket => {
        const on = socket.on.bind(socket) as (name: string, listener: unknown) => void;
        const translated = (name: string, listener: (data: unknown) => void) =>
          on(name, name === 'data' ? (data: unknown) => listener(translate(data)) : listener);
        socket.on = translated as typeof socket.on;
        onSocket(socket);
      }),
  };
  const positions = [withPlainIds(createInitialMatch(GAME_MODES.classic))];
  const latest = () => positions[positions.length - 1];
  const send = (isWhole: boolean) => {
    const shown = toPublicPositions(isWhole ? positions : positions.slice(-2));
    const text = gameToText({ match: shown[shown.length - 1], history: shown.slice(0, -1) });
    room.send(1, { game: 1, text, isWhole });
  };
  const play = (action: Action) => {
    positions.push(executeAction(latest(), action));
    send(false);
    if (latest().status !== 'ended' && latest().currentPlayerIndex === 0) {
      setImmediate(() => play(chooseComputerAction(latest(), 'easy')));
    }
  };
  const port = await freePort();
  const room = await hostRoom({
    network: old,
    port,
    seatCount: 2,
    about: { modeId: 'classic' },
    onSeats: () => {},
    onLeave: () => {},
    onArrive: () => {
      send(true);
      if (positions.length === 1) play({ type: 'flip', pieceIndex: 0 });
    },
    onMessage: (_, data) => {
      const { kind, turn, action } = data as Record<string, any>;
      if (kind === 'action' && turn === (latest().turnCount ?? 0)) play(action);
      else send(true);
    },
  });
  return { port, room, refused, latest };
}

it.each([1, 2] as const)('should still join a phone with room version %d', async version => {
  const { port, room, refused, latest } = await openOldRoom(version);
  const seat = await RoomSeat.join('127.0.0.1', { network, port });
  const text = await seat.wait();
  expect(refused).toHaveLength(3 - version);
  expect(text).toContain('經典暗棋，你是 1 號');
  expect(text).toContain('0 號：翻');
  expect(text.includes('連續 60 步')).toBe(version === 2);
  for (let moves = 0; !seat.isOver && moves < 60; moves++) await seat.play(choose(seat.turn()));
  expect(seat.turn().step).toBe(latest().turnCount);
  seat.leave();
  room.close();
});

it('should know the positions of every game in the app', () => {
  const versions = OPEN_GAMES.map(game => [game.id, game.stateVersion]);
  const inApp = BOARD_GAMES.map(game => [game.id, game.version]);
  const dark = findRoomGame('dark-chess')!.version;
  expect(new Map(versions as [string, number][])).toEqual(
    new Map([['three-kingdoms', dark], ['classic', dark], ...inApp] as [string, number][])
  );
});

it('should not bother a phone of today with an older greeting', async () => {
  const { host, wirePort } = await openRoom();
  expect((await connect(wirePort)('join_room', AT_HOME)).text).toContain('連續 60 步');
  expect(host.last!.online).toMatchObject({ metOtherVersion: false });
});

it('should say so when the phone is newer than this program', async () => {
  const EDIT = JSON.stringify(['src/net/room.ts', 'ROOM_VERSION = 3', 'ROOM_VERSION = 9']);
  const { wirePort } = await openRoom({ EDIT });
  const { text, isError } = await connect(wirePort)('join_room', AT_HOME);
  expect(isError).toBe(true);
  expect(text).toContain('版本不合');
});

it('should say why there is no way in', async () => {
  const port = await freePort();
  const call = connect(port);
  expect((await call('join_room', AT_HOME)).text).toContain('找不到這個房間');
  expect((await call('join_room', { room: '客廳' })).text).toContain('看不懂房號');
  expect((await call('join_room')).isError).toBe(true);
  await call('new_game', { game: 'three-reversi' });
  expect((await call('wait')).text).toBe('這一桌是跟電腦下，不是在房間裡');
});
