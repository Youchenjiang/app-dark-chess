import { SIZES } from '../../../src/games/three-checkers/star';
import { checkOnPhones } from '../checkOnPhones';
import { Phone, freePort, hasEnded, letPlay, until } from '../phones';

describe('three-checkers on phones', () => {
  checkOnPhones('three-checkers');

  it.each(SIZES)('should be played on the board that the host chose: %s', async variant => {
    const port = `${await freePort()}`;
    const host = new Phone({ LISTEN_PORT: port });
    await host.tell({ do: 'open', gameId: 'three-checkers', table: ['you', 'guest'], variant });
    await until(() => host.last?.online.stage === 'waiting');
    // The guest has made no choice of its own
    const guest = new Phone({ CONNECT_PORT: port });
    await guest.tell({ do: 'join', typed: '1' });
    await until(() => host.isPlaying && guest.isPlaying);
    expect(guest.last!.play!.state.size).toBe(variant);

    await letPlay([host, guest], true);
    await until(() => hasEnded(host) && hasEnded(guest), 60_000);
    expect(guest.last!.play!.state).toEqual(host.last!.play!.state);
  });
});
