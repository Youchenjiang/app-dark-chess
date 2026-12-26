/**
 * Whoever else is on the Wi-Fi can reach the room too
 */

import net from 'net';
import { Phone, checkNothingLeaked, hangUp, openRoom, until } from './phones';

jest.setTimeout(60_000);
afterEach(hangUp);

describe('Strangers', () => {
  const hello = { t: 'hello', app: 'tricrown', version: 3 };
  const line = (message: unknown) => `${JSON.stringify(message)}\n`;

  /** Say something to the room, and see what it answers until it hangs up */
  const say = (port: number, text: string | Buffer, ms = 8000) =>
    new Promise<string>((resolve, reject) => {
      let answer = '';
      const socket: net.Socket = net.createConnection({ host: '127.0.0.1', port }, () =>
        socket.write(text)
      );
      socket.on('data', chunk => (answer += chunk));
      socket.on('error', () => {});
      socket.on('close', () => resolve(answer));
      setTimeout(() => reject(new Error('Still connected')), ms).unref();
    });

  it('should be shown the door, whatever they send, while the room stays open', async () => {
    const { host, port, wirePort } = await openRoom();
    const noise = Buffer.from(Array.from({ length: 5000 }, (_, i) => (i * 7919) % 256));
    const answers = await Promise.all([
      say(port, 'GET / HTTP/1.1\r\nHost: x\r\n\r\n'),
      say(port, noise),
      say(port, 'x'.repeat(100_000)),
      say(port, line({ t: 'data', data: { kind: 'sync' } })),
      say(port, line({ ...hello, app: 'something else' })),
      say(port, '[]\n'),
      say(port, ''), // Says nothing
    ]);
    expect(answers.join('').replace(/\{"t":"beat"\}\n/g, '')).toBe('');
    expect(host.last!.online.stage).toBe('waiting');
    expect(host.problems).toBe('');

    // Many at once do not keep a real guest out for long
    const crowd = Array.from({ length: 40 }, () => say(port, ''));
    await Promise.all(crowd);
    const guest = new Phone({ CONNECT_PORT: `${wirePort}` });
    await guest.tell({ do: 'join', typed: '1' });
    await until(() => guest.last?.online.stage === 'playing');
  });

  it('should not break a game from inside a seat either', async () => {
    const { host, port } = await openRoom();
    const socket = net.createConnection({ host: '127.0.0.1', port });
    let answer = '';
    socket.on('data', chunk => (answer += chunk));
    socket.on('error', () => {});
    socket.write(line(hello));
    await until(() => host.last!.online.stage === 'playing');
    const nonsense = [
      null,
      3,
      'x',
      {},
      { kind: 'action' },
      { kind: 'action', game: 1, turn: 0 },
      { kind: 'action', game: 1, turn: 0, action: { type: 'flip', pieceIndex: 999 } },
      { kind: 'action', game: 1, turn: 0, action: { type: 'flip', pieceIndex: -1 } },
      { kind: 'action', game: 1, turn: 0, action: { type: 'move', fromIndex: 0, toIndex: 1e9 } },
      { kind: 'action', game: 1, turn: 0, action: { type: 'flip', pieceIndex: '__proto__' } },
      { kind: 'action', game: 9, turn: 0, action: { type: 'flip', pieceIndex: 0 } },
      { kind: 'action', game: 1, turn: 5, action: { type: 'flip', pieceIndex: 0 } },
      { kind: 'again', game: 1 },
      { kind: 'sync' },
    ];
    nonsense.forEach(data => socket.write(line({ t: 'data', data })));
    await until(() => answer.split('\n').length > 8);
    expect(host.last!.game.match!.turnCount ?? 0).toBe(0);
    expect(host.last!.online.stage).toBe('playing');
    expect(host.problems).toBe('');
    checkNothingLeaked(answer, [await host.everything()]);
    socket.destroy();
    await until(() => host.last!.online.seats[1] === 'away');
  });
});
