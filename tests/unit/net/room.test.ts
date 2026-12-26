/**
 * Rooms for any number of players and any game, over real connections
 */

import net from 'net';
import { createNetwork } from '../../../src/net/network';
import { HostedRoom, JoinedRoom, SeatState, hostRoom, joinRoom } from '../../../src/net/room';
import { toAddress, toRoomNumber } from '../../../src/net/roomNumber';

const network = createNetwork(net as never, async () => '127.0.0.1');
const PORT = 28700;
const open: (() => void)[] = [];
afterEach(() => open.splice(0).forEach(close => close()));

async function until(isTrue: () => unknown) {
  const end = Date.now() + 4000;
  while (!isTrue()) {
    if (Date.now() > end) throw new Error(`Waited in vain: ${isTrue}`);
    await new Promise(resolve => setTimeout(resolve, 5));
  }
}

async function openRoom(seatCount: number) {
  const log = { seats: [] as SeatState[], arrived: [] as number[], left: [] as number[] };
  const heard: [number, unknown][] = [];
  const room: HostedRoom = await hostRoom({
    network,
    port: PORT,
    seatCount,
    about: { game: 'anything', seatCount },
    onSeats: seats => (log.seats = seats),
    onArrive: seat => log.arrived.push(seat),
    onMessage: (seat, data) => heard.push([seat, data]),
    onLeave: seat => log.left.push(seat),
  });
  open.push(room.close);
  return { room, log, heard };
}

async function comeIn() {
  const log = { seat: 0, about: null as unknown, seats: [] as SeatState[], end: '' };
  const heard: unknown[] = [];
  const room: JoinedRoom = joinRoom({
    network,
    port: PORT,
    address: '127.0.0.1',
    onWelcome: ({ seat, about }) => Object.assign(log, { seat, about }),
    onSeats: seats => (log.seats = seats),
    onMessage: data => heard.push(data),
    onLost: () => {},
    onEnd: reason => (log.end = reason),
  });
  open.push(room.leave);
  await until(() => log.seat > 0 || log.end);
  return { room, log, heard };
}

describe('A room for three', () => {
  it('should seat everyone, and carry whatever is said to whom it is meant for', async () => {
    const host = await openRoom(3);
    expect(host.log.seats).toEqual(['here', 'open', 'open']);
    const [first, second] = [await comeIn(), await comeIn()];
    expect([first.log.seat, second.log.seat]).toEqual([1, 2]);
    expect(first.log.about).toEqual({ game: 'anything', seatCount: 3 });
    await until(() => first.log.seats.join() === 'here,here,here');

    const state = { 棋盤: ['將', null, { x: 1.5, 'a\nb': '「」😀' }], next: [0, 2] };
    host.room.send(2, state);
    second.room.send({ layout: state });
    await until(() => second.heard.length > 0 && host.heard.length > 0);
    expect(second.heard).toEqual([state]);
    expect(first.heard).toEqual([]);
    expect(host.heard).toEqual([[2, { layout: state }]]);

    expect((await comeIn()).log.end).toBe('full');
  });

  it('should give a seat to somebody else once it was left, and end for all together', async () => {
    const host = await openRoom(3);
    const [first, second] = [await comeIn(), await comeIn()];
    first.room.leave();
    await until(() => host.log.left.length > 0);
    expect(host.log.seats).toEqual(['here', 'open', 'here']);
    const third = await comeIn();
    expect(third.log.seat).toBe(1);
    expect(host.log.arrived).toEqual([1, 2, 1]);

    host.room.close();
    await until(() => second.log.end && third.log.end);
    expect([second.log.end, third.log.end]).toEqual(['closed', 'closed']);
  });

  it('should not open twice on one phone', async () => {
    await openRoom(2);
    await expect(openRoom(2)).rejects.toThrow();
  });
});

describe('Room numbers', () => {
  it('should be the last part of the address, or all of it', () => {
    expect(toRoomNumber('192.168.1.23')).toBe('23');
    expect(toAddress('23', '192.168.1.7')).toBe('192.168.1.23');
    expect(toAddress(' 10.0.0.5 ', null)).toBe('10.0.0.5');
  });

  it('should be nothing when it cannot be an address', () => {
    ['', '256', '-1', '1.2.3', '1.2.3.4.5', 'abc', '1.2.3.x'].forEach(typed =>
      expect(toAddress(typed, '192.168.1.7')).toBeNull()
    );
    expect(toAddress('23', null)).toBeNull();
  });
});
