/**
 * Zustand store: a game with other phones on the same Wi-Fi
 *
 * The phone that opened the room runs the match in the game store. The others send it what they
 * want to play and follow what it sends back, which never says what a face-down piece is.
 */

import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { readAction, toPublicPositions } from '../core/PublicView';
import { GAME_MODES } from '../core/GameModes';
import { Action, GameMode, Match } from '../core/types';
import { phoneNetwork } from '../net/phoneNetwork';
import { HostedRoom, JoinedRoom, RoomEnd, SeatState, hostRoom, joinRoom } from '../net/room';
import { toAddress } from '../net/roomNumber';
import { useGameStore } from './gameStore';
import { gameToText, textToGame } from './pastGames';
import type { Player } from './seats';

/** The seat of the last room, so that someone who closed the app gets it back */
const TICKET_KEY = '@dark-chess:room-ticket';

/** Whether this phone can connect to others at all; the browser cannot */
export const canPlayOnline = phoneNetwork !== null;

/** Why there is no room: `no-wifi` and `no-port` are about this phone, the rest about the other */
export type Problem = 'no-wifi' | 'no-port' | RoomEnd;

/** waiting: in a room that is not full yet */
export type Stage = 'lobby' | 'opening' | 'joining' | 'waiting' | 'playing';

/** What goes through the room. `game` counts the games played in it. */
type ToGuest = {
  game: number;
  /** Positions in the form used for past games */
  text: string;
  /** From the first position on, instead of only the last action */
  isWhole: boolean;
};
type ToHost =
  | { kind: 'action'; game: number; turn: number; action: Action }
  | { kind: 'again'; game: number }
  /** Something was missed: send the whole game */
  | { kind: 'sync' };

interface OnlineState {
  stage: Stage;
  isHost: boolean;
  /** Where others find the room this phone opened */
  address: string | null;
  problem: Problem | null;
  seats: SeatState[];
  /** Somebody with another version of the app tried to come in */
  metOtherVersion: boolean;
  /** This phone lost the room and is looking for it */
  isCut: boolean;
  /** The others are gone for good, or the room is */
  isOver: boolean;
  /** This phone asked for another game and waits for the others */
  wantsAgain: boolean;

  gameId: string | null;
  open: (gameId: string, players: Player[]) => Promise<void>;
  /** Take part in a room, given its number or its whole address */
  join: (typed: string) => Promise<void>;
  /** Another game in the same room, once everybody wants it */
  again: () => void;
  /** The computer goes on for whoever is gone. Only where the match runs. */
  letComputerPlay: () => void;
  leave: () => void;
}

type Situation = Omit<OnlineState, 'open' | 'join' | 'again' | 'letComputerPlay' | 'leave'>;
const LOBBY: Situation = {
  gameId: null,
  stage: 'lobby',
  isHost: false,
  address: null,
  problem: null,
  seats: [],
  metOtherVersion: false,
  isCut: false,
  isOver: false,
  wantsAgain: false,
};

/** Somebody is missing, so the game waits */
export const isPaused = ({ isCut, seats }: Pick<OnlineState, 'isCut' | 'seats'>) =>
  isCut || seats.includes('away');

const seatsAround = (own: number, count: number): Player[] =>
  Array.from({ length: count }, (_, seat) => (seat === own ? 'you' : 'guest'));

export const useOnlineStore = create<OnlineState>((set, get) => {
  /** Ends whatever this phone has open */
  let hangUp: () => void = () => {};
  /** Changes with every way in, so that a late answer to an earlier one is ignored */
  let visit = 0;
  let askAgain: () => void = () => {};

  const goTo = (state: Partial<Situation>) => {
    visit++;
    hangUp();
    hangUp = () => {};
    set({ ...LOBBY, ...state });
    return visit;
  };

  return {
    ...LOBBY,

    open: async (gameId, players) => {
      const mode = players.length === 2 ? GAME_MODES.classic : GAME_MODES.threeKingdoms;
      const now = goTo({ stage: 'opening', isHost: true, gameId });
      const address = (await phoneNetwork?.ownAddress()) ?? null;
      if (now !== visit) return;
      if (!phoneNetwork || !address) {
        goTo({ problem: 'no-wifi' });
        return;
      }

      const count = mode.playerCount;
      let game = 0;
      let firstPlayer = Math.floor(Math.random() * count);
      const wantAgain = new Set<number>();
      let room: HostedRoom | null = null;

      const send = (seat: number, positions: Match[], isWhole: boolean) => {
        const shown = toPublicPositions(positions);
        const text = gameToText({ match: shown[shown.length - 1], history: shown.slice(0, -1) });
        const message: ToGuest = { game, text, isWhole };
        room?.send(seat, message);
      };
      const sendWhole = (seat: number) => {
        const { match, history } = useGameStore.getState();
        if (match && game > 0) send(seat, [...history, match], true);
      };
      const guests = Array.from({ length: count - 1 }, (_, i) => i + 1);

      // Whatever changes the match, everybody hears of it
      const stopWatching = useGameStore.subscribe((state, before) => {
        const { match, gameId } = state;
        if (!state.isApart || !match || match === before.match) return;
        const isNext = gameId === before.gameId && match.status !== 'ended';
        guests.forEach(seat =>
          isNext ? send(seat, [before.match!, match], false) : sendWhole(seat)
        );
      });
      const startGame = () => {
        game++;
        wantAgain.clear();
        set({ stage: 'playing', wantsAgain: false });
        useGameStore.getState().startApart(mode, seatsAround(0, count), firstPlayer);
        firstPlayer = (firstPlayer + 1) % count;
      };
      const wantsAgain = (seat: number) => {
        if (useGameStore.getState().match?.status !== 'ended') return;
        wantAgain.add(seat);
        if (wantAgain.size === count) startGame();
      };

      try {
        room = await hostRoom({
          network: phoneNetwork,
          seatCount: count,
          about: { modeId: mode.id },
          onSeats: seats => {
            if (now === visit) set({ seats });
          },
          onArrive: seat => {
            if (game > 0) sendWhole(seat);
            else if (!get().seats.includes('open')) startGame();
          },
          onMessage: (seat, data) => {
            const message = (data ?? {}) as Partial<ToHost> & Record<string, unknown>;
            if (message.kind === 'sync') sendWhole(seat);
            if (message.game !== game) return; // Sent before the present game began
            if (message.kind === 'again') wantsAgain(seat);
            if (message.kind !== 'action') return;
            const { match, playFor } = useGameStore.getState();
            const action = readAction(message.action);
            const isTimely = message.turn === (match?.turnCount ?? 0);
            // Something was missed over there when it cannot be played here
            if (!action || !isTimely || !playFor(seat, action)) sendWhole(seat);
          },
          onOtherVersion: () => {
            if (now === visit) set({ metOtherVersion: true });
          },
          onLeave: () => {
            if (game === 0) return;
            set({ isOver: true, wantsAgain: false });
            stopWatching();
            room?.close();
          },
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

      let mode: GameMode | undefined;
      let ownSeat = 0;
      let game = 0;
      let room: JoinedRoom | null = null;
      const send = (message: ToHost) => room?.send(message);
      const askHost = (action: Action, turn: number) =>
        send({ kind: 'action', game, turn, action });

      const receive = (data: unknown) => {
        const message = (data ?? {}) as Partial<ToGuest>;
        const sent = typeof message.text === 'string' ? textToGame(message.text) : null;
        if (!mode || !sent || typeof message.game !== 'number') return;
        if (sent.match.mode.id !== mode.id) return;

        const isNew = message.game !== game;
        const { match, history, follow } = useGameStore.getState();
        let course = sent.history;
        if (!message.isWhole) {
          if (isNew || !match || sent.history[0]?.turnCount !== match.turnCount) {
            send({ kind: 'sync' });
            return;
          }
          course = [...history, match];
        }
        game = message.game;
        follow({
          match: sent.match,
          history: course,
          seats: seatsAround(ownSeat, mode.playerCount),
          isNew,
          askHost,
        });
        set({
          gameId: 'dark-chess',
          ...(isNew ? { stage: 'playing', wantsAgain: false } : { stage: 'playing' }),
        });
      };

      room = joinRoom({
        network: phoneNetwork,
        address,
        ticket: readTicket(last, address),
        onWelcome: ({ seat, ticket, about }) => {
          const { modeId } = (about ?? {}) as { modeId?: unknown };
          mode = Object.values(GAME_MODES).find(known => known.id === modeId);
          if (!mode) {
            goTo({ problem: 'version' });
            return;
          }
          ownSeat = seat;
          AsyncStorage.setItem(TICKET_KEY, JSON.stringify({ address, ticket })).catch(() => {});
          set({ stage: get().stage === 'joining' ? 'waiting' : get().stage, isCut: false });
        },
        onSeats: seats => set({ seats }),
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

    letComputerPlay: () => {
      const { isHost, seats } = get();
      if (!isHost) return;
      const { replaceWithComputer } = useGameStore.getState();
      seats.forEach((state, seat) => state !== 'here' && replaceWithComputer(seat));
      goTo({});
    },

    leave: () => {
      goTo({});
      useGameStore.getState().endApart();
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
