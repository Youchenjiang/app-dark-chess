/**
 * How to play, for the cards one swipes through
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Actor, Spot, Stage } from '../../components/Stage';
import { COLORS } from '../../ui/theme';
import type { GameRules, RuleCard, SideColor } from '../types';
import { Stone } from './Stone';

/** A stone that lies there, one that is placed, or one that turns black, each by its moment */
interface Placed {
  at: Spot;
  color: SideColor;
  comes?: number;
  turns?: number;
}

interface SquaresProps {
  columns: number;
  rows: number;
  cell: number;
  stones: Placed[];
  /** Where the next stone may go, until it does */
  here: Spot;
  moments: number;
  isPlaying: boolean;
}

const Squares: React.FC<SquaresProps> = ({
  columns,
  rows,
  cell,
  stones,
  here,
  moments,
  isPlaying,
}) => {
  const size = cell * 0.84;
  const dot = cell * 0.36;
  return (
    <View style={[styles.board, { width: columns * cell, height: rows * cell }]}>
      {Array.from({ length: columns * rows }, (_, i) => (
        <View key={i} style={[styles.square, { width: cell, height: cell }]} />
      ))}
      <Stage
        width={columns * cell}
        height={rows * cell}
        unit={cell}
        style={styles.stage}
        moments={moments}
        still={1}
        isPlaying={isPlaying}
      >
        <Actor at={here} size={dot} goes={1}>
          <View style={[styles.dot, { width: dot, height: dot }]} />
        </Actor>
        {stones.map(({ at, color, comes, turns }) => (
          <React.Fragment key={at.join()}>
            <Actor at={at} size={size} comes={comes} turnsAway={turns}>
              <Stone color={color} size={size} />
            </Actor>
            {turns !== undefined && (
              <Actor at={at} size={size} turnsUp={turns}>
                <Stone color="black" size={size} />
              </Actor>
            )}
          </React.Fragment>
        ))}
      </Stage>
    </View>
  );
};

const trap = (a: SideColor, b: SideColor): RuleCard => ({
  line: '夾住一整排，全變你的',
  spoken: '黑棋下在空位，和另一顆黑棋夾住中間的棋，全部變成黑棋',
  Picture: ({ width, height, isPlaying }) => (
    <Squares
      {...{ isPlaying }}
      columns={4}
      rows={1}
      cell={Math.floor(Math.min(width / 4, height, 76))}
      moments={4}
      here={[3, 0]}
      stones={[
        { at: [0, 0], color: 'black' },
        { at: [1, 0], color: a, turns: 3 },
        { at: [2, 0], color: b, turns: 2 },
        { at: [3, 0], color: 'black', comes: 1 },
      ]}
    />
  ),
});

const directions = (a: SideColor, b: SideColor): RuleCard => ({
  line: '橫、直、斜都可以夾',
  spoken: '下在角落，橫的、直的和斜的三排都翻過來',
  Picture: ({ height, isPlaying }) => (
    <Squares
      {...{ isPlaying }}
      columns={4}
      rows={4}
      cell={Math.floor(height / 4)}
      moments={5}
      here={[0, 0]}
      stones={[
        { at: [0, 0], color: 'black', comes: 1 },
        { at: [1, 0], color: a, turns: 2 },
        { at: [2, 0], color: b, turns: 2 },
        { at: [3, 0], color: 'black' },
        { at: [0, 1], color: b, turns: 3 },
        { at: [0, 2], color: a, turns: 3 },
        { at: [0, 3], color: 'black' },
        { at: [1, 1], color: a, turns: 4 },
        { at: [2, 2], color: b, turns: 4 },
        { at: [3, 3], color: 'black' },
      ]}
    />
  ),
});

const COUNTS: [SideColor, number][] = [
  ['black', 7],
  ['green', 5],
  ['red', 3],
];
const MOST = COUNTS[0][1];
/** Every side's stones are laid out in a row, and the longest row wins */
const most = (playerCount: number): RuleCard => ({
  line: '下完時，棋最多的贏',
  spoken: '大家都不能下就結束，棋子最多的贏',
  Picture: ({ width, height, isPlaying }) => {
    const step = Math.floor(Math.min((width - 12) / MOST, 44));
    const size = step * 0.86;
    const left = (width - step * MOST) / 2;
    const end = MOST + 1;
    const heightOf = (row: number) => (height * (row + 0.5)) / playerCount;
    return (
      <Stage {...{ width, height, isPlaying }} moments={end + 1} rest={0} still={end}>
        <Actor at={[width / 2, heightOf(0)]} size={step * MOST + 10} height={step + 10} comes={end}>
          <View style={[styles.winner, { width: step * MOST + 10, height: step + 10 }]} />
        </Actor>
        {COUNTS.slice(0, playerCount).flatMap(([color, count], row) =>
          Array.from({ length: count }, (_, i) => (
            <Actor
              key={`${color}-${i}`}
              at={[left + (i + 0.5) * step, heightOf(row)]}
              size={size}
              comes={i + 1}
            >
              <Stone color={color} size={size} />
            </Actor>
          ))
        )}
      </Stage>
    );
  },
});

export const rules = (playerCount: number): GameRules => {
  const [a, b]: SideColor[] = playerCount === 2 ? ['green', 'green'] : ['green', 'red'];
  return {
    cards: [trap(a, b), directions(a, b), most(playerCount)],
    details: [
      '一定要夾得到才能下',
      '一次可以翻好幾排',
      '沒地方夾就跳過這一輪',
      '棋全被翻走，可放任何棋旁邊',
      '一樣多就和棋',
    ],
  };
};

const styles = StyleSheet.create({
  board: { flexDirection: 'row', flexWrap: 'wrap', borderRadius: 4, backgroundColor: COLORS.board },
  stage: { position: 'absolute' },
  square: { borderWidth: 0.5, borderColor: COLORS.boardLine },
  dot: {
    borderRadius: 20,
    borderWidth: 2,
    borderColor: COLORS.accentText,
    backgroundColor: COLORS.move,
  },
  winner: { borderRadius: 30, borderWidth: 3, borderColor: COLORS.select },
});
