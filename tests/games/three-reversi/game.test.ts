import game from '../../../src/games/three-reversi';
import { checkGame } from '../checkGame';

describe('黑白棋', () => {
  // One action fills one cell, and 72 are empty at the start
  checkGame(game, { games: 30, mostTurns: 73 });

  it('should say how many stones turned', () => {
    const state = game.engine.start(2, () => 0);
    expect(game.describePlayer(state, 0)).toEqual({ color: 'black', text: '2 子' });
    expect(game.describeAction(state, 0, { cell: 19 })).toEqual({
      text: '翻1子',
      sound: 'capture',
    });
  });

  it('should have words for a stone that turns nothing', () => {
    const state = { ...game.engine.start(3, () => 0), turn: 1 };
    state.stones = state.stones.map(side => (side === 1 ? 0 : side));
    expect(game.describeAction(state, 1, { cell: 20 })).toEqual({ text: '放一子', sound: 'move' });
  });
});
