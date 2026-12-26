/**
 * A tiny game with everything the app has to handle: all prepare at once in secret, then take
 * turns, somebody can be knocked out, and some actions show what was hidden.
 *
 * Everyone hides a number from 1 to 3. In turn, a player says "pass" or guesses somebody's
 * number. A right guess knocks them out. The last one left wins; ten turns are a draw.
 */

import React from 'react';
import { Pressable, Text, View } from 'react-native';
import type { GameDefinition } from '../../src/games/types';

export interface State {
  /** 0 while not chosen, -1 for a number that is not to be seen */
  numbers: number[];
  out: boolean[];
  turn: number;
  left: number;
}
export type Action = { hide: number } | { guess: number; at: number } | { pass: true };

const isPreparing = ({ numbers }: State) => numbers.some(n => n === 0);
const remaining = ({ out }: State) => out.flatMap((isOut, player) => (isOut ? [] : [player]));

export const secretGame: GameDefinition<State, Action> = {
  id: 'secrets',
  name: '猜數',
  playerCounts: [3, 2],
  version: 1,
  hasSecrets: true,
  engine: {
    start: count => ({
      numbers: Array(count).fill(0),
      out: Array(count).fill(false),
      turn: 0,
      left: 10,
    }),
    playersToAct: state =>
      secretGame.engine.result(state)
        ? []
        : isPreparing(state)
          ? state.numbers.flatMap((n, player) => (n === 0 ? [player] : []))
          : [state.turn],
    legalActions: (state, player) =>
      !secretGame.engine.playersToAct(state).includes(player)
        ? []
        : isPreparing(state)
          ? [1, 2, 3].map(hide => ({ hide }))
          : [
              { pass: true },
              ...remaining(state)
                .filter(p => p !== player)
                .flatMap(at => [1, 2, 3].map(guess => ({ guess, at }))),
            ],
    apply(state, player, action) {
      const isLegal = secretGame.engine
        .legalActions(state, player)
        .some(legal => JSON.stringify(legal) === JSON.stringify(action));
      if (!isLegal) throw new Error('Not legal');
      if ('hide' in action) {
        const numbers = state.numbers.map((n, p) => (p === player ? action.hide : n));
        return { ...state, numbers };
      }
      const out = state.out.map(
        (isOut, p) =>
          isOut || ('at' in action && p === action.at && state.numbers[p] === action.guess)
      );
      const count = out.length;
      let turn = (player + 1) % count;
      while (out[turn]) turn = (turn + 1) % count;
      return { ...state, out, turn, left: state.left - 1 };
    },
    result(state) {
      const players = remaining(state);
      if (players.length === 1) return { winner: players[0], reason: '猜光對手' };
      return state.left === 0 ? { winner: null, reason: '沒人猜中' } : null;
    },
    isOut: (state, player) => state.out[player],
    viewFor: (state, viewer) => ({
      ...state,
      numbers: state.numbers.map((n, p) => (p === viewer || n === 0 || state.out[p] ? n : -1)),
    }),
    revealed: (_state, action) => 'guess' in action,
  },
  chooseAction: view => (isPreparing(view) ? { hide: 2 } : { pass: true }),
  describePlayer: (state, player) => ({
    color: (['red', 'green', 'black'] as const)[player],
    text: state.numbers[player] > 0 ? `藏 ${state.numbers[player]}` : '藏 ?',
  }),
  describeAction: (_state, _player, action) => ({
    text: 'hide' in action ? '藏好了' : 'guess' in action ? '猜一次' : '不猜',
    sound: 'guess' in action ? 'capture' : 'move',
  }),
  Emblem: () => <View />,
  rules: playerCount => ({
    cards: [{ line: `${playerCount} 個人猜`, Picture: () => <Text>？</Text> }],
    details: ['猜中就贏'],
  }),
  PlayerDetail: ({ state, player }) => <Text>{`數字 ${state.numbers[player]}`}</Text>,
  Board: ({ state, player, viewer, recent, suggestion, onAction, onHint }) => (
    <View>
      <Text testID="numbers">{state.numbers.join()}</Text>
      <Text testID="looks">{`${player} ${viewer} ${recent.map(r => r.player).join()}`}</Text>
      {suggestion && <Text testID="suggestion">{JSON.stringify(suggestion)}</Text>}
      <Pressable testID="touch" onPress={() => onHint('選一個')} />
      {(player === null ? [] : secretGame.engine.legalActions(state, player)).map(action => (
        <Pressable
          key={JSON.stringify(action)}
          testID={JSON.stringify(action)}
          onPress={() => onAction(action)}
        />
      ))}
    </View>
  ),
};
