/**
 * The cards that explain a game: every one of them, by swiping and by the arrows
 */

import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { RuleCards } from '../../src/components/RuleCards';
import { BOARD_GAMES } from '../../src/games';
import type { GameRules } from '../../src/games/types';
import { DARK_CHESS_RULES } from '../../src/ui/darkChessRules';

const ALL: [string, GameRules][] = [
  ...Object.entries(DARK_CHESS_RULES),
  ...BOARD_GAMES.flatMap(game =>
    game.playerCounts.map((count): [string, GameRules] => [
      `${game.id}, ${count}`,
      game.rules(count),
    ])
  ),
];
const place = () => screen.getByLabelText(/^第 \d 張/).props.accessibilityLabel;
const isOff = (label: string) => screen.getByLabelText(label).props.accessibilityState.disabled;

describe.each(ALL)('%s', (_, rules) => {
  it('should show a picture and one line per card, and the rest behind a press', () => {
    const onClose = jest.fn();
    render(<RuleCards title="玩法" rules={rules} onClose={onClose} />);
    const { cards, details } = rules;
    cards.forEach(({ line, spoken }, i) => {
      expect(screen.getByText(line).props.numberOfLines).toBe(1);
      expect([...line].length).toBeLessThanOrEqual(11);
      if (spoken) expect(screen.getByLabelText(spoken)).toBeTruthy();
      expect(place()).toBe(`第 ${i + 1} 張，共 ${cards.length} 張`);
      expect([isOff('上一張'), isOff('下一張')]).toEqual([i === 0, i === cards.length - 1]);
      if (i < cards.length - 1) fireEvent.press(screen.getByLabelText('下一張'));
    });
    fireEvent.press(screen.getByLabelText('上一張'));
    expect(place()).toBe(`第 ${cards.length - 1} 張，共 ${cards.length} 張`);

    expect(screen.queryByText(details[0])).toBeNull();
    fireEvent.press(screen.getByText('詳細'));
    details.forEach(line => {
      expect(screen.getByText(line)).toBeTruthy();
      expect([...line].length).toBeLessThanOrEqual(15);
    });
    fireEvent.press(screen.getByText('看圖'));
    expect(place()).toBe(`第 1 張，共 ${cards.length} 張`);
    fireEvent.press(screen.getByText('知道了'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

it('should follow a swipe, and ignore the bounce past either end', () => {
  render(<RuleCards title="玩法" rules={ALL[0][1]} note="作弊" onClose={() => {}} />);
  expect(screen.getByText('作弊')).toBeTruthy();
  const pages = screen.getByTestId('rule-cards');
  const { width } = [pages.props.style].flat(2).find(style => style?.width);
  const swipeTo = (x: number) =>
    act(() => {
      fireEvent.scroll(pages, { nativeEvent: { contentOffset: { x, y: 0 } } });
    });
  swipeTo(width * 1.9);
  expect(place()).toBe('第 3 張，共 4 張');
  swipeTo(-width);
  swipeTo(width * 9);
  expect(place()).toBe('第 3 張，共 4 張');
});
