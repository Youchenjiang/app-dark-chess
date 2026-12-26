/**
 * Phones that vanish without a word, and apps that were closed
 */

import { Phone, checkNothingLeaked, hangUp, isAt, seen, startGame, until } from './phones';

jest.setTimeout(60_000);
afterEach(hangUp);

describe('A lost phone', () => {
  it('should notice a phone that went out of reach without a word', async () => {
    const { host, guest, wire } = await startGame();
    wire.isDead = true;
    await until(() => host.last!.online.seats[1] === 'away' && guest.last!.online.isCut);
    wire.isDead = false;
    await until(() => host.last!.online.seats[1] === 'here' && !guest.last!.online.isCut);
  });

  it('should go on when the app that keeps the room comes back from the background', async () => {
    const { host, guest } = await startGame();
    await host.tell({ do: 'playOn', isOn: true });
    await guest.tell({ do: 'playOn', isOn: true });
    await until(() => isAt(guest, 4));
    host.freeze(true);
    await until(() => guest.last!.online.isCut);
    host.freeze(false);
    await until(() => !guest.last!.online.isCut && host.last!.online.seats[1] === 'here');
    const turn = guest.turn;
    await until(() => isAt(host, turn + 4) && isAt(guest, turn + 4));
  });

  it('should give the seat back to someone whose app was closed', async () => {
    const { host, guest, wire, wirePort } = await startGame();
    await host.tell({ do: 'playOn', isOn: true });
    await guest.tell({ do: 'playOn', isOn: true });
    await until(() => isAt(guest, 6));
    guest.kill();
    await until(() => host.last!.online.seats[1] === 'away');

    // A third phone cannot take the seat meanwhile
    const other = new Phone({ CONNECT_PORT: `${wirePort}` });
    await other.tell({ do: 'join', typed: '1' });
    await until(() => other.last?.online.problem === 'full');

    const back = new Phone({
      CONNECT_PORT: `${wirePort}`,
      STORAGE: JSON.stringify(guest.ticket),
    });
    await back.tell({ do: 'join', typed: '127.0.0.1' });
    await until(() => back.last?.game.match && back.turn === host.turn);
    expect((await back.everything()).map(seen)).toEqual((await host.everything()).map(seen));
    checkNothingLeaked(wire.heard, [await host.everything()]);
  });
});
