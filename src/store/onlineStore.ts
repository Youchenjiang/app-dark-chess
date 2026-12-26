/**
 * Zustand store: a game with other phones on the same Wi-Fi
 *
 * The phone that opened the room runs the game, for the computers and friends at its table too.
 * The others send it what they want to play and follow what it sends back, which holds only what
 * they may see.
 */

import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { phoneNetwork } from '../net/phoneNetwork';
import { HostedRoom, JoinedRoom, RoomEnd, SeatState, hostRoom, joinRoom } from '../net/room';
import { toAddress } from '../net/roomNumber';
import { RoomGame, findRoomGame } from './roomGames';
import { Player, isComputer, readPlayers } from './seats';

/** The seat of the last room, so that someone who closed the app gets it back */
const TICKET_KEY = '@dark-chess:room-ticket';

/** Whether this phone can connect to others at all; the browser cannot */
export const canPlayOnline = phoneNetwork !== null;

/** Why there is no room: `no-wifi` and `no-port` are about this phone, the rest about the other */
export type Problem = 'no-wifi' | 'no-port' | RoomEnd;

/** waiting: in a room that is not full yet */
export type Stage = 'lobby' | 'opening' | 'joining' | 'waiting' | 'playing';

/** What everybody who comes in is told first */
interface About {
  gameId: string;
  gameVersion: number;
}
/** What goes through the room. `game` counts the games played in it. */
interface ToGuest {
  game: number;
  /** Actions played in it so far */
  turn: number;
  /** For each player: the seat of their phone in the room, 0 for everybody on the host's */
  phones: number[];
  /** You, guests and computers, as that phone sees them */
  players: Player[];
  /** What `RoomGame.toText` made of the game */
  text: string;
  /** From the first position on, instead of only the last action */
  isWhole: boolean;
}
type ToHost =
  | { kind: 'action'; game: number; turn: number; action: unknown }
  | { kind: 'again'; game: number }
  /** Something was missed: send the whole game */
  | { kind: 'sync' };

interface OnlineState {
  stage: Stage;
  isHost: boolean;
  /** What is played in the room */
  gameId: string | null;
  /** Where others find the room this phone opened */
  address: string | null;
  problem: Problem | null;
  /**
   * Who is there, by player. Computers and people on the host's phone always are. Before the first
   * game it lists the phones instead, starting with the one that opened the room.
   */
  seats: SeatState[];
  /** The seat of this phone in the room */
  phone: number;
  /** Somebody with another version of the app tried to come in */
  metOtherVersion: boolean;
  /** This phone lost the room and is looking for it */
  isCut: boolean;
  /** The room is gone for good. Never where it was opened. */
  isOver: boolean;
  /** This phone asked for another game and waits for the others */
  wantsAgain: boolean;

  /** Open a room for a game between these players, 'you' first */
  open: (gameId: string, table: Player[]) => Promise<void>;
  /** Take part in a room, given its number or its whole address */
  join: (typed: string) => Promise<void>;
  /** Another game in the same room, once everybody who is still there wants it */
  again: () => void;
  /**
   * Computers go on for everyone who is not there. Only where the game runs. Whoever comes back
   * gets their seat back.
   */
  letComputerPlay: () => void;
  leave: () => void;
}

type Situation = Omit<OnlineState, 'open' | 'join' | 'again' | 'letComputerPlay' | 'leave'>;
const LOBBY: Situation = {
  stage: 'lobby',
  isHost: false,
  gameId: null,
  address: null,
  problem: null,
  seats: [],
  phone: 0,
  metOtherVersion: false,
  isCut: false,
  isOver: false,
  wantsAgain: false,
};

/** Somebody is missing, so the game waits */
export const isPaused = ({ isCut, seats }: Pick<OnlineState, 'isCut' | 'seats'>) =>
  isCut || seats.some(state => state !== 'here');

/** Everybody as the phone of one player knows them */
const playersFor = (own: number, players: Player[]): Player[] =>
  players.map((seat, player) => (player === own ? 'you' : isComputer(seat) ? seat : 'guest'));

export const useOnlineStore = create<OnlineState>((set, get) => {
  /** Ends whatever this phone has open */
  let hangUp: () => void = () => {};
  /** Changes with every way in, so that a late answer to an earlier one is ignored */
  let visit = 0;
  let askAgain: () => void = () => {};
  let replaceMissing: () => void = () => {};
  let played: RoomGame | null = null;

  const goTo = (state: Partial<Situation>) => {
    visit++;
    hangUp();
    hangUp = askAgain = replaceMissing = () => {};
    set({ ...LOBBY, ...state });
    return visit;
  };

  return {
    ...LOBBY,

    open: async (gameId, table) => {
      const now = goTo({ stage: 'opening', isHost: true, gameId });
      const address = (await phoneNetwork?.ownAddress()) ?? null;
      if (now !== visit) return;
      const roomGame = findRoomGame(gameId);
      if (!phoneNetwork || !address || !roomGame) {
        goTo({ problem: 'no-wifi' });
        return;
      }
      played = roomGame;

      const count = table.length;
      let guestCount = 0;
      /** For each place at the table, the seat in the room of whoever plays there */
      const phonesAtTable = table.map(seat => (seat === 'guest' ? ++guestCount : 0));
      /** The same for each player of the game being played; a computer plays on this phone */
      let phones = phonesAtTable;
      /** Who is there, by their seat in the room */
      let present: SeatState[] = [];
      let game = 0;
      let beginner = Math.floor(Math.random() * count);
      const wantAgain = new Set<number>();
      let room: HostedRoom | null = null;

      const showSeats = () =>
        set({ seats: game === 0 ? present : phones.map(phone => present[phone]) });
      const send = (player: number, isWhole: boolean) => {
        const look = roomGame.look();
        if (!look || game === 0 || phones[player] === 0) return;
        const text = roomGame.toText(player, isWhole);
        const players = playersFor(player, look.players);
        const { turn } = look;
        const message: ToGuest = { game, turn, phones, players, text, isWhole };
        room?.send(phones[player], message);
      };
      const sendAll = (isWhole: boolean) => phones.forEach((_, player) => send(player, isWhole));

      const startGame = () => {
        const turned = roomGame.startsWithFirst ? beginner : 0;
        const turn = <T>(seats: T[]) => seats.map((_, i) => seats[(i + turned) % count]);
        // Nobody waits for whoever left after the last game
        const isMissing = (phone: number) => present[phone] !== 'here';
        const seatsNow = table.map((seat, i) =>
          isMissing(phonesAtTable[i]) ? ('normal' as const) : seat
        );
        phones = turn(phonesAtTable.map(phone => (isMissing(phone) ? 0 : phone)));
        game++;
        wantAgain.clear();
        roomGame.start(turn(seatsNow), beginner);
        beginner = (beginner + 1) % count;
        set({ stage: 'playing', wantsAgain: false });
        showSeats();
      };
      /** The place at the table of a player of the present game */
      const placeOf = (player: number) => {
        const you = roomGame.look()!.players.indexOf('you');
        return (player - you + count) % count;
      };
      const startAgainIfWanted = () => {
        const isWanted = present.every((state, phone) => state !== 'here' || wantAgain.has(phone));
        if (isWanted && roomGame.look()?.isEnded) startGame();
      };
      const wantsAgain = (phone: number) => {
        if (!roomGame.look()?.isEnded) return;
        wantAgain.add(phone);
        startAgainIfWanted();
      };

      const receive = (phone: number, data: unknown) => {
        const message = (data ?? {}) as Partial<ToHost> & Record<string, unknown>;
        const player = phones.indexOf(phone);
        if (message.kind === 'sync') send(player, true);
        if (message.game !== game || game === 0) return; // Sent before the present game began
        if (message.kind === 'again') wantsAgain(phone);
        if (message.kind !== 'action' || player < 0) return;
        const { turn, action } = message;
        // Something was missed over there when it cannot be played here
        const isPlayed = Number.isInteger(turn) && roomGame.playFor(player, action, Number(turn));
        if (!isPlayed) send(player, true);
      };

      // Whatever changes, everybody hears of it
      const stopWatching = roomGame.watch(isStep => sendAll(!isStep));
      try {
        room = await hostRoom({
          network: phoneNetwork,
          seatCount: guestCount + 1,
          about: { gameId, gameVersion: roomGame.version } satisfies About,
          onSeats: seats => {
            if (now !== visit) return;
            present = seats;
            showSeats();
            if (wantAgain.size > 0) startAgainIfWanted();
          },
          onArrive: phone => {
            if (game === 0) {
              if (present.every(state => state === 'here')) startGame();
              return;
            }
            if (!phones.includes(phone)) {
              // A computer went on for them
              const place = phonesAtTable.indexOf(phone);
              const player = phones.findIndex((_, i) => placeOf(i) === place);
              phones = phones.map((old, i) => (i === player ? phone : old));
              showSeats();
              roomGame.returnToGuest(player);
            } else {
              send(phones.indexOf(phone), true);
            }
          },
          onMessage: receive,
          onOtherVersion: () => {
            if (now === visit) set({ metOtherVersion: true });
          },
          onLeave: phone => wantAgain.delete(phone),
        });
      } catch {
        stopWatching();
        if (now === visit) goTo({ problem: 'no-port' });
        return;
      }
      const opened = room;
      const end = () => {
        stopWatching();
        opened.close();
      };
      if (now !== visit) {
        end();
        return;
      }
      hangUp = end;
      askAgain = () => wantsAgain(0);
      replaceMissing = () => {
        const missing = phones.flatMap((phone, i) => (present[phone] === 'here' ? [] : [i]));
        phones = phones.map((phone, i) => (missing.includes(i) ? 0 : phone));
        showSeats();
        missing.forEach(roomGame.replaceWithComputer);
      };
      set({ stage: 'waiting', address });
    },

    join: async typed => {
      const now = goTo({ stage: 'joining' });
      const ownAddress = (await phoneNetwork?.ownAddress()) ?? null;
      const address = toAddress(typed, ownAddress);
      const last = await AsyncStorage.getItem(TICKET_KEY).catch(() => null);
      if (now !== visit) return;
      if (!phoneNetwork || !address) {
        goTo({ problem: ownAddress ? 'not-found' : 'no-wifi' });
        return;
      }

      let roomGame: RoomGame | undefined;
      let game = 0;
      let present: SeatState[] = [];
      let phones: number[] | null = null;
      let room: JoinedRoom | null = null;
      const send = (message: ToHost) => room?.send(message);
      const askHost = (action: unknown, turn: number) =>
        send({ kind: 'action', game, turn, action });
      const showSeats = () =>
        set({ seats: phones ? phones.map(phone => present[phone] ?? 'here') : present });
      const outdated = () => {
        goTo({ problem: 'version' });
        roomGame?.leave();
      };

      const receive = (data: unknown) => {
        const message = (data ?? {}) as Partial<ToGuest>;
        const { text, turn, isWhole = false } = message;
        const players = readPlayers(message.players, null);
        const isReadable =
          roomGame && players && typeof text === 'string' && typeof message.game === 'number';
        if (!isReadable || typeof turn !== 'number' || !Array.isArray(message.phones)) return;

        const isNew = message.game !== game;
        if (!roomGame!.follow({ text, isWhole, turn, isNew, players, askHost })) {
          if (isWhole) outdated();
          else send({ kind: 'sync' });
          return;
        }
        game = message.game!;
        phones = message.phones;
        showSeats();
        set(isNew ? { stage: 'playing', wantsAgain: false } : { stage: 'playing' });
      };

      room = joinRoom({
        network: phoneNetwork,
        address,
        ticket: readTicket(last, address),
        onWelcome: ({ seat, ticket, about }) => {
          const { gameId, gameVersion } = (about ?? {}) as Partial<About>;
          roomGame = findRoomGame(gameId);
          if (!roomGame || roomGame.version !== gameVersion) {
            outdated();
            return;
          }
          played = roomGame;
          AsyncStorage.setItem(TICKET_KEY, JSON.stringify({ address, ticket })).catch(() => {});
          const stage = get().stage === 'joining' ? 'waiting' : get().stage;
          set({ stage, gameId: roomGame.id, phone: seat, isCut: false });
        },
        onSeats: seats => {
          present = seats;
          showSeats();
        },
        onMessage: receive,
        onLost: () => set({ isCut: true }),
        onEnd: reason => {
          if (now !== visit) return;
          if (get().stage === 'playing') set({ isOver: true, isCut: false, wantsAgain: false });
          else goTo({ problem: reason });
        },
      });
      const joined = room;
      hangUp = joined.leave;
      askAgain = () => send({ kind: 'again', game });
    },

    again: () => {
      if (get().isOver || get().wantsAgain) return;
      set({ wantsAgain: true });
      askAgain();
    },

    letComputerPlay: () => replaceMissing(),

    leave: () => {
      goTo({});
      played?.leave();
      played = null;
    },
  };
});

/** The ticket for this address, if the last room was there */
function readTicket(text: string | null, address: string): string | undefined {
  try {
    const saved = JSON.parse(text ?? 'null');
    return saved?.address === address && typeof saved.ticket === 'string'
      ? saved.ticket
      : undefined;
  } catch {
    return undefined;
  }
}
