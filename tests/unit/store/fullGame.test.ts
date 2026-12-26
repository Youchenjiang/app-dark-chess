/**
 * Plays whole random games through the store, the way players would, and checks
 * that every game keeps going until someone wins or the game is drawn.
 */

import { useGameStore } from '../../../src/store/gameStore';
import { GAME_MODES } from '../../../src/core/GameModes';
import { getLegalMoves } from '../../../src/core/GameEngine';
import { GameMode, Match } from '../../../src/core/types';

/** Small seeded generator so a failing game can be replayed */
function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function expectConsistent(match: Match): void {
  const onBoard = match.board.filter(p => p !== null).length;
  const captured = Object.values(match.capturedByFaction).reduce((n, list) => n + list.length, 0);
  // Plain checks instead of expect(): this runs tens of thousands of times
  if (onBoard + captured !== 32) throw new Error('Pieces were lost or duplicated');

  if (match.status === 'in-progress') {
    const faction = match.playerFactionMap[match.currentPlayerIndex];
    if (match.activeFactions[match.currentFactionIndex] !== faction) {
      throw new Error(`Turn mismatch: player holds ${faction}`);
    }
  }
}

function playRandomGame(mode: GameMode, random: () => number, maxTurns: number): Match {
  useGameStore.setState({
    others: mode.playerCount === 2 ? ['friend', 'empty'] : ['friend', 'friend'],
  });
  useGameStore.getState().newMatch();

  for (let turn = 0; turn < maxTurns; turn++) {
    const { match, flipPiece, movePiece, capturePiece } = useGameStore.getState();
    if (match!.status === 'ended') break;

    const legal = getLegalMoves(match!);
    const actions = [
      ...legal.flips.map(i => () => flipPiece(i)),
      ...legal.moves.map(m => () => movePiece(m.fromIndex, m.toIndex)),
      // Captures are weighted so games reach eliminations
      ...legal.captures.flatMap(m => Array(6).fill(() => capturePiece(m.fromIndex, m.toIndex))),
    ];
    if (actions.length === 0) throw new Error('Current player is stuck');

    actions[Math.floor(random() * actions.length)]();
    const { error, match: after } = useGameStore.getState();
    if (error) throw new Error(`Legal action rejected: ${error}`);
    expectConsistent(after!);
  }
  return useGameStore.getState().match!;
}

describe('Full random games', () => {
  const realRandom = Math.random;
  afterEach(() => {
    Math.random = realRandom;
  });

  it('should always finish a Three Kingdoms game with a winner or a draw', () => {
    const endings: Record<string, number> = {};
    for (let seed = 1; seed <= 150; seed++) {
      Math.random = createRandom(seed);
      const match = playRandomGame(GAME_MODES.threeKingdoms, createRandom(seed + 1000), 3000);
      expect(match.status).toBe('ended');
      expect(match.endReason).toBeTruthy();
      expect(match.winner === null).toBe(match.endReason === 'draw');
      endings[match.endReason!] = (endings[match.endReason!] ?? 0) + 1;
    }
    // Both kinds of ending must actually show up, or this test proves little
    expect(endings.elimination).toBeGreaterThan(10);
    expect(endings['most-captures']).toBeGreaterThan(10);
  });

  it('should end every Classic game, if need be in a draw', () => {
    const endings: Record<string, number> = {};
    for (let seed = 1; seed <= 40; seed++) {
      Math.random = createRandom(seed);
      const match = playRandomGame(GAME_MODES.classic, createRandom(seed + 1000), 1500);
      expect(match.status).toBe('ended');
      expect(match.winner === null).toBe(match.endReason === 'draw');
      endings[match.endReason!] = (endings[match.endReason!] ?? 0) + 1;
    }
    expect(endings.draw).toBeGreaterThan(5);
    expect(endings['most-captures']).toBeUndefined();
  });
});
