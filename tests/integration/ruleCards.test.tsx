/**
 * The cards that explain a game: every one of them, by swiping and by the arrows
 */

import React from 'react';
import { AccessibilityInfo, StyleSheet, ViewStyle } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { RuleCards } from '../../src/components/RuleCards';
import { BOARD_GAMES } from '../../src/games';
import type { GameRules } from '../../src/games/types';
import { DARK_CHESS_RULES } from '../../src/ui/darkChessRules';

type Element = ReturnType<typeof screen.getByText>;

const ALL: [string, GameRules][] = [
  ...Object.entries(DARK_CHESS_RULES),
  ...BOARD_GAMES.flatMap(game =>
    game.playerCounts.flatMap(count =>
      (game.variants?.map(({ id }) => id) ?? ['']).map((board): [string, GameRules] => [
        `${game.id}, ${count} ${board}`,
        game.rules(count, board),
      ])
    )
  ),
];

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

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

describe('the scenes', () => {
  const SIZE = { width: 313, height: 236 };
  /** Where everything stands now, and how clearly it shows */
  const frame = () =>
    JSON.stringify(
      screen.root
        .findAll((node: Element) => typeof node.type === 'string')

        .map(({ props }: Element) => StyleSheet.flatten(props.style) ?? {})
        .map(({ opacity, transform }: ViewStyle) => [opacity, transform])
    );
  const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));

  it.each(ALL)('%s: should move in every picture, and stand still when told to', (_, rules) => {
    rules.cards.forEach(({ Picture }) => {
      const { rerender, unmount } = render(<Picture {...SIZE} isPlaying={false} />);
      const still = frame();
      wait(3000);
      expect(frame()).toBe(still);

      rerender(<Picture {...SIZE} isPlaying />);
      const seen = new Set<string>();
      for (let i = 0; i < 12; i++) {
        wait(300);
        seen.add(frame());
      }
      expect(seen.size).toBeGreaterThan(3);

      rerender(<Picture {...SIZE} isPlaying={false} />);
      expect(frame()).toBe(still);
      unmount();
      expect(jest.getTimerCount()).toBe(0);
    });
  });

  it('should start again after a pause', () => {
    const [{ Picture }] = ALL[0][1].cards;
    render(<Picture {...SIZE} isPlaying />);
    wait(400);
    const start = frame();
    wait(1500);
    expect(frame()).not.toBe(start);
    let isBack = false;
    for (let i = 0; i < 80 && !isBack; i++) {
      wait(100);
      isBack = frame() === start;
    }
    expect(isBack).toBe(true);
  });

  it('should play only the card in view, and none when the phone asks for less motion', async () => {
    const isPlaying: boolean[] = [];
    const card = (i: number) => ({
      line: `第${i}`,
      Picture: (props: { isPlaying: boolean }) => {
        isPlaying[i] = props.isPlaying;
        return null;
      },
    });
    const rules = { cards: [card(0), card(1), card(2)], details: ['一'] };
    const asked = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const { unmount } = render(<RuleCards title="玩法" rules={rules} onClose={() => {}} />);
    await act(async () => {});
    expect(isPlaying).toEqual([true, false, false]);
    fireEvent.press(screen.getByLabelText('下一張'));
    expect(isPlaying).toEqual([false, true, false]);
    unmount();

    asked.mockResolvedValue(true);
    render(<RuleCards title="玩法" rules={rules} onClose={() => {}} />);
    await act(async () => {});
    expect(isPlaying).toEqual([false, false, false]);
    asked.mockResolvedValue(false);
  });
});
