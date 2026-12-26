import armyChess from '../../../src/games/three-luzhanqi';
import { ArmyState, engine } from '../../../src/games/three-luzhanqi/engine';
import { nodeAt } from '../../../src/games/three-luzhanqi/map';
import { describeRival } from '../../../src/games/three-luzhanqi/notes';
import { checkGame, createRandom } from '../checkGame';
import { placed, startedGame } from './helpers';

describe('軍棋', () => {
  checkGame(armyChess, { games: 60, mostTurns: 2000 });

  it('should stay small enough to save and send, to the end of a game', () => {
    const random = createRandom(8);
    let state = startedGame(8);
    let largest = 0;
    while (!state.end) {
      const actions = engine.legalActions(state, state.turn);
      state = engine.apply(state, state.turn, actions[Math.floor(random() * actions.length)]);
      largest = Math.max(largest, JSON.stringify(state).length);
    }
    expect(largest).toBeLessThan(4096);
  });

  describe('words', () => {
    const from = nodeAt(0, 0, 4);
    const to = nodeAt(1, 0, 0);
    const note = (attacker: string, defender?: string, change = (state: ArmyState) => state) =>
      armyChess.describeAction(
        change(placed({ '0:0,4': attacker, ...(defender ? { '1:0,0': defender } : {}) })),
        0,
        { type: 'move', from, to }
      );

    it('should say how a clash ended without naming the pieces', () => {
      expect(note('3', '4')).toEqual({ text: '吃掉一顆', sound: 'capture' });
      expect(note('4', '3').text).toBe('撞輸了');
      expect(note('4', '4').text).toBe('同歸於盡');
      expect(note('4', 'F').text).toBe('奪下軍旗');
      expect(note('4', '3', state => engine.viewFor(state, 0)).text).toBe('交戰');
    });

    it('should tell quiet moves apart', () => {
      expect(note('3')).toEqual({ text: '走棋', sound: 'move' });
      const state = placed({ '0:0,0': '3', '0:4,1': '3' });
      const action = (a: number, b: number) =>
        armyChess.describeAction(state, 0, { type: 'move', from: a, to: b }).text;
      expect(action(nodeAt(0, 0, 0), nodeAt(0, 1, 1))).toBe('進行營');
      expect(action(nodeAt(0, 4, 1), nodeAt(0, 5, 1))).toBe('進大本營');
      expect(armyChess.describeAction(state, 0, { type: 'setup', layout: '' }).sound).toBe('flip');
    });

    it('should show how many pieces are left, or that a side is out', () => {
      const state = startedGame();
      expect(armyChess.describePlayer(state, 1)).toEqual({ color: 'red', text: '剩 25' });
      const out = { ...state, out: [false, true, false] };
      expect(armyChess.describePlayer(out, 1).text).toBe('出局');
    });
  });

  describe('what is known of a rival piece', () => {
    const start = engine.viewFor(startedGame(2), 0);
    const at = (kind: string) => start.armies[0].indexOf(kind);
    const [front, back] = [25 + 2, 25 + 17];
    const after = (clashes: ArmyState['clashes'], view = start) => ({ ...view, clashes });

    it('should say whether it moved and what it has beaten', () => {
      expect(describeRival(start, front, 0)).toBe('沒動過');
      expect(describeRival(after([[front, at('4'), 'attacker']]), front, 0)).toBe('動過，比旅長大');
      expect(describeRival(after([[at('4'), back, 'defender']]), back, 0)).toBe(
        '沒動過，比旅長大，或地雷'
      );
      // The strongest it has beaten counts
      const twice = after([
        [front, at('4'), 'attacker'],
        [front, at('8'), 'attacker'],
      ]);
      expect(describeRival(twice, front, 0)).toBe('動過，比旅長大');
    });

    it('should count clashes with others, and leave out those of other pieces', () => {
      expect(describeRival(after([[front, 55, 'attacker']]), front, 0)).toBe('動過，贏過 1 次');
      expect(describeRival(after([[front, at('M'), 'attacker']]), front, 0)).toBe(
        '動過，贏過 1 次'
      );
      expect(describeRival(after([[front, 55, 'none']]), 25, 0)).toBe('沒動過');
    });

    it('should name a piece that is known, and always fit one line', () => {
      expect(describeRival(start, at('F'), 0)).toBe('軍旗');
      const clashes: ArmyState['clashes'] = [[at('4'), back, 'defender']];
      expect([...describeRival(after(clashes), back, 0)].length).toBeLessThanOrEqual(15);
    });
  });
});
