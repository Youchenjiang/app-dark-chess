/**
 * The checks themselves, on the smallest game there is: take one or two stones, last one wins
 */

import { GameDefinition } from '../../src/games/types';
import { checkGame } from './checkGame';

interface Stones {
  left: number;
  next: number;
  count: number;
}

const stones: GameDefinition<Stones, number> = {
  id: 'stones',
  name: '石子',
  playerCounts: [3, 2],
  version: 1,
  hasSecrets: false,
  engine: {
    start: (count, random) => ({ left: 10 + Math.floor(random() * 5), next: 0, count }),
    playersToAct: ({ left, next }) => (left > 0 ? [next] : []),
    legalActions: ({ left, next }, player) =>
      player === next ? [1, 2].filter(taken => taken <= left) : [],
    apply: ({ left, next, count }, player, taken) => {
      if (player !== next || taken > left) throw new Error('Not legal');
      return { left: left - taken, next: (next + 1) % count, count };
    },
    result: ({ left, next, count }) =>
      left > 0 ? null : { winner: (next + count - 1) % count, reason: '拿到最後一顆' },
    isOut: () => false,
    viewFor: state => state,
    revealed: () => false,
  },
  chooseAction: ({ left, count }) => (left % count === 2 ? 2 : 1),
  describePlayer: (_, player) => ({
    color: (['red', 'green', 'black'] as const)[player],
    text: '',
  }),
  describeAction: (_, __, taken) => ({ text: `拿 ${taken} 顆`, sound: 'capture' }),
  Emblem: () => null,
  Board: () => null,
  rules: () => ({
    cards: ['拿一到三顆', '輪流拿', '拿到最後一顆就贏'].map(line => ({
      line,
      Picture: () => null,
    })),
    details: [],
  }),
};

describe('Stones', () => checkGame(stones, { mostTurns: 14 }));
