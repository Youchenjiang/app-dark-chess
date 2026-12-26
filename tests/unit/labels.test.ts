/**
 * The hint line has room for one line only, so everything it can say has to stay short
 */

import { createInitialMatch } from '../../src/core/BoardGenerator';
import { GAME_MODES } from '../../src/core/GameModes';
import { LastAction, Match, Piece } from '../../src/core/types';
import {
  MAX_HINT_LENGTH,
  describeOthersActions,
  describeSelection,
  describeSuggestion,
  getPlayerNames,
} from '../../src/ui/labels';

/** Length in full-width characters */
const lengthOf = (text: string) =>
  [...text].reduce((sum, char) => sum + (char.charCodeAt(0) < 256 ? 0.6 : 1), 0);

const modes = Object.values(GAME_MODES);
const start = (index: number): Match => {
  const match = createInitialMatch(modes[index]);
  const ids = match.factions.map(f => f.id);
  return { ...match, playerFactionMap: Object.fromEntries(ids.map((id, i) => [i, id])) };
};

describe.each(modes.map((mode, i) => [mode.name, i] as const))('Hints in %s', (_name, i) => {
  const match = start(i);
  const pieces = match.board.filter((p): p is Piece => p !== null);

  it('should fit for every piece of every side', () => {
    const texts = [0, 1].flatMap(player =>
      pieces.map(p => describeSelection({ ...match, currentPlayerIndex: player }, p) ?? '')
    );
    texts.push(...pieces.map(p => describeSelection({ ...match, playerFactionMap: {} }, p)!));
    expect(texts.some(text => text.startsWith('對手的'))).toBe(true);
    texts.forEach(text => expect([text, lengthOf(text) <= MAX_HINT_LENGTH]).toEqual([text, true]));
  });

  it('should fit for what the others did, at its longest', () => {
    const count = match.mode.playerCount;
    const played = (playerIndex: number): Match => {
      const lastAction: LastAction = {
        type: 'capture',
        playerIndex,
        fromIndex: 0,
        toIndex: 1,
        piece: pieces[0],
        captured: pieces[1],
        eliminatedFactionIds: [],
      };
      return { ...match, lastAction, currentPlayerIndex: 0 };
    };
    const states = Array.from({ length: count - 1 }, (_, n) => played(n + 1));
    (['friend', 'normal'] as const).forEach(seat => {
      const seats = Array.from({ length: count }, (_, n) => (n === 0 ? 'you' : seat));
      const latest = states[states.length - 1];
      const text = describeOthersActions(latest, states.slice(0, -1), getPlayerNames(seats))!;
      expect(text.match(/吃/g)).toHaveLength(count - 1);
      expect(lengthOf(text)).toBeLessThanOrEqual(MAX_HINT_LENGTH);
    });
  });

  it('should fit for suggestions', () => {
    const target = match.board.findIndex(p => p !== null);
    const empty = { ...match, board: match.board.map((p, n) => (n === target ? p : null)) };
    [
      describeSuggestion(match, { type: 'flip', pieceIndex: target }),
      describeSuggestion(match, { type: 'capture', fromIndex: target, toIndex: target }),
      describeSuggestion(empty, { type: 'move', fromIndex: target, toIndex: target + 1 }),
    ].forEach(text => expect(lengthOf(text)).toBeLessThanOrEqual(MAX_HINT_LENGTH));
  });
});

describe('Names', () => {
  it('should tell the person on this phone from everyone else', () => {
    expect(getPlayerNames(['you', 'guest'])).toEqual(['你', '對手']);
    expect(getPlayerNames(['guest', 'you'])).toEqual(['對手', '你']);
    expect(getPlayerNames(['guest', 'you', 'guest'])).toEqual(['對手二', '你', '對手一']);
    expect(getPlayerNames(['you', 'guest', 'easy'])).toEqual(['你', '對手', '電腦']);
    expect(getPlayerNames(['you', 'friend'])).toEqual(['玩家一', '玩家二']);
    expect(getPlayerNames(['you', 'hard', 'easy'])).toEqual(['你', '電腦一', '電腦二']);
  });
});
