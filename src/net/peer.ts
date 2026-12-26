/**
 * Messages over one connection: a line of JSON each, and a sign of life when there is nothing to
 * say. Whatever does not follow that closes the connection, because it is not our app.
 */

/** What the socket of the phone and the one of Node have in common */
export interface RawSocket {
  on(event: string, listener: (...args: any[]) => void): unknown;
  setEncoding(encoding: 'latin1'): unknown;
  setNoDelay(noDelay: boolean): unknown;
  write(data: string, encoding: 'latin1'): unknown;
  end(data: string, encoding: 'latin1'): unknown;
  destroy(): unknown;
}

export type Message = Record<string, unknown>;

/** Longest line taken from the other side */
const MAX_LINE = 1_000_000;

export interface Timing {
  /** Between signs of life */
  beatMs: number;
  /** Silence after which the other side is taken to be gone */
  silenceMs: number;
  /** Time a new connection gets to say who it is */
  helloMs: number;
  /** Between attempts to get back to a room */
  retryMs: number;
}
export const TIMING: Timing = { beatMs: 2000, silenceMs: 7000, helloMs: 4000, retryMs: 1500 };

/** Plain ASCII, so a character can never be cut in two between packets */
const toLine = (message: Message) =>
  JSON.stringify(message).replace(
    /[\u007f-\uffff]/g,
    char => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`
  ) + '\n';

export class Peer {
  onMessage: (message: Message) => void = () => {};
  onClose: () => void = () => {};
  /** Longest line taken, short until the other side has said who it is */
  maxLine = 1000;

  private rest = '';
  private lastHeard = Date.now();
  private isClosed = false;
  private readonly heart: ReturnType<typeof setInterval>;

  constructor(
    private readonly socket: RawSocket,
    timing: Timing
  ) {
    socket.setEncoding('latin1');
    socket.setNoDelay(true);
    socket.on('data', chunk => this.read(String(chunk)));
    socket.on('error', () => this.close());
    socket.on('close', () => this.close());
    let lastBeat = Date.now();
    this.heart = setInterval(() => {
      const now = Date.now();
      // The phone was asleep, so it heard nobody; give the other side another chance
      if (now - lastBeat > timing.beatMs * 2) this.lastHeard = now;
      lastBeat = now;
      if (now - this.lastHeard > timing.silenceMs) this.close();
      else this.send({ t: 'beat' });
    }, timing.beatMs);
  }

  trust(): void {
    this.maxLine = MAX_LINE;
  }

  send(message: Message): void {
    if (this.isClosed) return;
    try {
      this.socket.write(toLine(message), 'latin1');
    } catch {
      this.close(); // Lost a moment ago, and its event is still on the way
    }
  }

  /** Close, with a last message if there is something to say */
  close(last?: Message): void {
    if (this.isClosed) return;
    this.isClosed = true;
    clearInterval(this.heart);
    try {
      if (last) {
        this.socket.end(toLine(last), 'latin1');
        setTimeout(() => this.socket.destroy(), 1000); // Time for it to get there
      } else {
        this.socket.destroy();
      }
    } catch {
      // It was gone already
    }
    this.onClose();
  }

  private read(chunk: string): void {
    this.lastHeard = Date.now();
    this.rest += chunk;
    const lines = this.rest.split('\n');
    this.rest = lines.pop()!;
    for (const line of lines) {
      if (this.isClosed) return;
      const message = line.length <= this.maxLine ? parse(line) : null;
      if (!message) return this.close();
      if (message.t !== 'beat') this.onMessage(message);
    }
    if (this.rest.length > this.maxLine) this.close();
  }
}

function parse(line: string): Message | null {
  try {
    const message: unknown = JSON.parse(line);
    const isMessage =
      typeof message === 'object' && message !== null && typeof (message as Message).t === 'string';
    return isMessage ? (message as Message) : null;
  } catch {
    return null;
  }
}
