/**
 * A person on a phone against a program on a computer, over real connections. The phone is the
 * app without its screen, as in tests/lan.
 */

import net from 'net';
import { McpServer } from '../../src/bots/node/mcp';
import { RoomSeat } from '../../src/bots/node/room';
import type { OpenTurn } from '../../src/bots/format';
import { createNetwork } from '../../src/net/network';
import {
  Phone,
  checkNothingLeaked,
  freePort,
  hangUp,
  hasEnded,
  openRoom,
  until,
} from '../lan/phones';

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

/** Takes when it can, and turns pieces over before walking about */
function choose({ moves }: OpenTurn): number {
  const good = moves.filter(move => move.takes);
  const flips = moves.filter(move => move.flip !== undefined);
  const choices = good.length > 0 ? good : flips.length > 0 ? flips : moves;
  return choices[Math.floor(Math.random() * choices.length)].id;
}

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
  expect(text).toContain('對方還在想');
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
  await until(() => first.host.last!.online.isOver);

  const second = await openRoom();
  const seat = await RoomSeat.join('127.0.0.1', { network, port: second.wirePort });
  await second.host.tell({ do: 'leave' });
  await until(() => seat.problem !== null);
  expect(await seat.wait()).toContain('手機把房間關了');
});

it('should join a phone with the app of before classic games could end in a draw', async () => {
  const EDIT = JSON.stringify(['src/net/room.ts', 'ROOM_VERSION = 2', 'ROOM_VERSION = 1']);
  const { host, wire, wirePort } = await openRoom({ SEED: '1', EDIT });
  const call = connect(wirePort);
  await host.tell({ do: 'playOn', isOn: true });
  const { text } = await call('join_room', AT_HOME);
  expect(text).toContain('能走的');
  expect(text).not.toContain('連續 60 步');
  // Also on the way back
  wire.isBlocked = true;
  wire.cut();
  await until(() => host.last!.online.seats.includes('away'));
  wire.isBlocked = false;
  await until(() => !host.last!.online.seats.includes('away'));
  expect(await playToTheEnd(call, host)).toContain('這一局結束');
});

it('should not bother a phone of today with an older greeting', async () => {
  const { host, wirePort } = await openRoom();
  expect((await connect(wirePort)('join_room', AT_HOME)).text).toContain('連續 60 步');
  expect(host.last!.online).toMatchObject({ metOtherVersion: false });
});

it('should say so when the phone is newer than this program', async () => {
  const EDIT = JSON.stringify(['src/net/room.ts', 'ROOM_VERSION = 2', 'ROOM_VERSION = 9']);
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
