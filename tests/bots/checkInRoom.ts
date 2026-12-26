/**
 * A program at the table of real phones: whole games from start to end, and again. A game has a
 * file of its own, so that they run side by side.
 */

import net from 'net';
import { findOpenGame } from '../../src/bots/games';
import { fromPublic } from '../../src/bots/games/darkChess';
import { RoomSeat } from '../../src/bots/node/room';
import { createNetwork } from '../../src/net/network';
import { Phone, hangUp, hasEnded, letPlay, openRoom, until } from '../lan/phones';
import { choose } from './choose';

const network = createNetwork(net, async () => null);
const LAYOUT = '3574818649752B93B6M987MFM';

export function checkInRoom(id: string): void {
  jest.setTimeout(60_000);
  afterEach(hangUp);
  const isDark = ['classic', 'three-kingdoms'].includes(id);
  const gameId = isDark ? 'dark-chess' : id;
  const { playerCounts } = findOpenGame(id)!;

  it.each(playerCounts)('should go from start to end with %d, and again', async players => {
    const table = ['you', 'guest', 'guest'].slice(0, players);
    const { host, wirePort } = await openRoom({ SEED: '2' }, gameId, table);
    const seat = await RoomSeat.join('127.0.0.1', { network, port: wirePort, patienceMs: 500 });
    const others = [host];
    if (players === 3) {
      expect(await seat.wait()).toContain('還要等 1 支手機');
      const guest = new Phone({ CONNECT_PORT: `${wirePort}` });
      others.push(guest);
      await guest.tell({ do: 'join', typed: '1' });
    }
    await letPlay(others, true);

    for (const round of [1, 2]) {
      await until(() => others.every(phone => phone.isPlaying && !hasEnded(phone)));
      await until(() => seat.look().includes('能走的') || seat.look().includes('別人還在想'));
      expect(seat.game.id).toBe(id);
      const { you } = seat.turn();
      expect(host.seats[you]).toBe('guest');
      const own = seat.game.id === 'three-luzhanqi' && round === 1 ? LAYOUT : null;
      if (own) await seat.play({ layout: own });
      for (let moves = 0; !seat.isOver; moves++) {
        expect(moves).toBeLessThan(1500);
        await seat.wait();
        if (!seat.isOurTurn) continue;
        const turn = seat.turn();
        expect(turn.players).toBe(players);
        await seat.play(choose(turn));
        expect(host.problems).toBe('');
      }
      await until(() => others.every(hasEnded));
      const { result, step } = seat.turn();
      expect(step).toBe(host.turn);
      const { play, game } = host.last!;
      const real = play
        ? findOpenGame(id)!.result(play.state)
        : findOpenGame(id)!.result(fromPublic(game.match!));
      expect(result).toEqual(real);
      if (own) expect(play!.state.armies[you]).toBe(own);
      if (round === 2) break;
      await letPlay(others, false);
      others.forEach(phone => phone.tell({ do: 'again' }));
      await seat.again();
      await until(() => others.every(phone => !hasEnded(phone)));
      await letPlay(others, true);
    }
    seat.leave();
  });
}
