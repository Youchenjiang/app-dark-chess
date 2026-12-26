import net from 'net';
import { findOpenGame } from '../../../src/bots/games';
import { RoomSeat } from '../../../src/bots/node/room';
import { SIZES } from '../../../src/games/three-checkers/star';
import { createNetwork } from '../../../src/net/network';
import { Phone, freePort, hasEnded, until } from '../../lan/phones';
import { checkInRoom } from '../checkInRoom';
import { choose } from '../choose';

describe('three-checkers in a room', () => {
  checkInRoom('three-checkers');

  it.each(SIZES)('should be played on the board that the phone chose: %s', async variant => {
    const port = await freePort();
    const host = new Phone({ LISTEN_PORT: `${port}`, SEED: '1' });
    await host.tell({ do: 'open', gameId: 'three-checkers', table: ['you', 'guest'], variant });
    await until(() => host.last?.online.stage === 'waiting');
    const network = createNetwork(net, async () => null);
    const seat = await RoomSeat.join('127.0.0.1', { network, port, patienceMs: 500 });
    await host.tell({ do: 'playOn', isOn: true });
    const said = await seat.wait();
    const { cells } = findOpenGame('three-checkers', variant)!.map(2);
    expect(said).toContain(`每人 ${variant === 'six' ? 6 : 10} 顆`);
    expect(seat.game.map(2).cells).toEqual(cells);
    expect(seat.turn().cells).toHaveLength(cells.length);
    while (!seat.isOver) {
      await seat.wait();
      if (seat.isOurTurn) await seat.play(choose(seat.turn()));
    }
    await until(() => hasEnded(host));
    seat.leave();
  });
});
