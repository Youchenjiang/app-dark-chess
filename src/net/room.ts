/**
 * A room on the Wi-Fi: one phone keeps it, the others come in and come back after a lost
 * connection. It knows seats, not games: what is played goes through as it is, for any number of
 * players.
 */

import type { Network } from './network';
import { Message, Peer, TIMING, Timing } from './peer';

export const ROOM_PORT = 28617;

/** Raise it whenever phones with different versions could not play together */
// 2: classic games can end in a draw. 3: every game, for two or three phones
export const ROOM_VERSION = 3;
const APP = 'tricrown';

/** Connections that have not said who they are; more than this are turned away */
const MAX_STRANGERS = 8;

/** open: nobody yet. away: somebody lost the connection, and their place is kept. */
export type SeatState = 'open' | 'here' | 'away';

export interface HostedRoom {
  send: (seat: number, data: unknown) => void;
  /** Tell everyone it is over, and stop */
  close: () => void;
}

interface HostOptions {
  network: Network;
  /** Seat 0 belongs to this phone */
  seatCount: number;
  /** Told to everyone who comes in */
  about: unknown;
  onSeats: (seats: SeatState[]) => void;
  /** Somebody came in or came back, and knows nothing of what has happened so far */
  onArrive: (seat: number) => void;
  onMessage: (seat: number, data: unknown) => void;
  /** Somebody left on purpose; the seat is open again */
  onLeave: (seat: number) => void;
  /** Somebody could not come in, because their app is older or newer */
  onOtherVersion?: () => void;
  port?: number;
  timing?: Timing;
}

interface Seat {
  ticket: string;
  peer: Peer | null;
}

/** Hard enough to guess for anyone who only shares the Wi-Fi */
const newTicket = () =>
  Array.from({ length: 4 }, () => Math.random().toString(36).slice(2, 10)).join('');

export async function hostRoom({
  network,
  seatCount,
  about,
  onSeats,
  onArrive,
  onMessage,
  onLeave,
  onOtherVersion = () => {},
  port = ROOM_PORT,
  timing = TIMING,
}: HostOptions): Promise<HostedRoom> {
  const guests: (Seat | null)[] = Array.from({ length: seatCount - 1 }, () => null);
  const strangers = new Set<Peer>();
  let isOpen = true;

  const states = (): SeatState[] => [
    'here',
    ...guests.map(guest => (!guest ? 'open' : guest.peer ? 'here' : 'away')),
  ];
  const tellSeats = () => {
    const seats = states();
    guests.forEach(guest => guest?.peer?.send({ t: 'seats', seats }));
    onSeats(seats);
  };

  const welcome = (peer: Peer, index: number, ticket: string) => {
    const seat = index + 1;
    const before = guests[index]?.peer;
    const guest: Seat = { ticket, peer };
    guests[index] = guest;
    if (before) {
      // The same phone, back before its old connection was missed
      before.onClose = () => {};
      before.close();
    }
    peer.trust();
    peer.onMessage = message => {
      if (message.t === 'data') onMessage(seat, message.data);
      if (message.t !== 'leave') return;
      guests[index] = null;
      peer.onClose = () => {};
      peer.close();
      tellSeats();
      onLeave(seat);
    };
    peer.onClose = () => {
      guest.peer = null;
      if (isOpen) tellSeats();
    };
    peer.send({ t: 'welcome', seat, ticket, about });
    tellSeats();
    onArrive(seat);
  };

  const receive = (peer: Peer, message: Message) => {
    strangers.delete(peer);
    if (message.t !== 'hello' || message.app !== APP) return peer.close();
    if (message.version !== ROOM_VERSION) {
      onOtherVersion();
      return peer.close({ t: 'refused', reason: 'version' });
    }

    const known = guests.findIndex(guest => guest !== null && guest.ticket === message.ticket);
    const free = known >= 0 ? known : guests.indexOf(null);
    if (free < 0) return peer.close({ t: 'refused', reason: 'full' });
    return welcome(peer, free, known >= 0 ? guests[known]!.ticket : newTicket());
  };

  const server = await network.listen(port, socket => {
    if (!isOpen || strangers.size >= MAX_STRANGERS) {
      socket.on('error', () => {});
      socket.destroy();
      return;
    }
    const peer = new Peer(socket, timing);
    strangers.add(peer);
    const timer = setTimeout(() => peer.close(), timing.helloMs);
    peer.onClose = () => {
      clearTimeout(timer);
      strangers.delete(peer);
    };
    peer.onMessage = message => {
      clearTimeout(timer);
      receive(peer, message);
    };
  });
  onSeats(states());

  return {
    send: (seat, data) => guests[seat - 1]?.peer?.send({ t: 'data', data }),
    close: () => {
      if (!isOpen) return;
      isOpen = false;
      guests.forEach(guest => guest?.peer?.close({ t: 'closed' }));
      strangers.forEach(peer => peer.close());
      server.close();
    },
  };
}

/** Why a guest is not in the room, or no longer */
export type RoomEnd = 'not-found' | 'version' | 'full' | 'closed';

export interface JoinedRoom {
  send: (data: unknown) => void;
  leave: () => void;
}

export interface Welcome {
  seat: number;
  /** Shown when coming back, to get the same seat */
  ticket: string;
  about: unknown;
}

interface GuestOptions {
  network: Network;
  address: string;
  /** From an earlier welcome to the same room */
  ticket?: string;
  onWelcome: (welcome: Welcome) => void;
  onSeats: (seats: SeatState[]) => void;
  onMessage: (data: unknown) => void;
  /** The connection was lost; it is being looked for again until `leave` */
  onLost: () => void;
  onEnd: (reason: RoomEnd) => void;
  port?: number;
  timing?: Timing;
}

const SEAT_STATES: unknown[] = ['open', 'here', 'away'];

export function joinRoom({
  network,
  address,
  ticket,
  onWelcome,
  onSeats,
  onMessage,
  onLost,
  onEnd,
  port = ROOM_PORT,
  timing = TIMING,
}: GuestOptions): JoinedRoom {
  let peer: Peer | null = null;
  let isIn = true;
  let hasBeenIn = false;
  let retry: ReturnType<typeof setTimeout> | undefined;

  const end = (reason: RoomEnd) => {
    if (!isIn) return;
    isIn = false;
    clearTimeout(retry);
    peer?.close();
    onEnd(reason);
  };
  const missed = () => {
    if (!isIn) return;
    if (!hasBeenIn) end('not-found');
    else retry = setTimeout(knock, timing.retryMs);
  };

  const knock = async () => {
    let socket;
    try {
      socket = await network.connect(address, port);
    } catch {
      return missed();
    }
    const current = new Peer(socket, timing);
    if (!isIn) return current.close();
    peer = current;
    let isWelcome = false;
    const timer = setTimeout(() => current.close(), timing.helloMs);

    current.onClose = () => {
      clearTimeout(timer);
      if (peer === current) peer = null;
      if (isIn && isWelcome) onLost();
      missed();
    };
    current.onMessage = message => {
      if (message.t === 'refused') {
        const isOutdated = message.reason === 'version';
        // Turned away on the way back: the seat is gone
        return end(isOutdated ? 'version' : hasBeenIn ? 'closed' : 'full');
      }
      if (message.t === 'closed') return end('closed');
      if (message.t === 'welcome') {
        if (typeof message.ticket !== 'string' || typeof message.seat !== 'number') return;
        clearTimeout(timer);
        isWelcome = true;
        hasBeenIn = true;
        ticket = message.ticket;
        onWelcome({ seat: message.seat, ticket, about: message.about });
      }
      if (!isWelcome) return;
      if (message.t === 'data') onMessage(message.data);
      const { seats } = message;
      if (message.t === 'seats' && Array.isArray(seats)) {
        onSeats(seats.filter(seat => SEAT_STATES.includes(seat)));
      }
    };
    current.trust();
    current.send({ t: 'hello', app: APP, version: ROOM_VERSION, ticket });
    return undefined;
  };
  knock();

  return {
    send: data => peer?.send({ t: 'data', data }),
    leave: () => {
      if (!isIn) return;
      isIn = false;
      clearTimeout(retry);
      peer?.close({ t: 'leave' });
    },
  };
}
