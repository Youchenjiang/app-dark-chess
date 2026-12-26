/**
 * How to play, for the cards one swipes through
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon } from '../../components/IconButton';
import { COLORS } from '../../ui/theme';
import type { GameRules, RuleCard, SideColor } from '../types';
import { Marble } from './Marble';
import { PLACES, STAR_HEIGHT, STAR_WIDTH } from './drawing';
import { MOVES_PER_PLAYER } from './engine';
import { HOLES, SIDES } from './star';

const ROW = Math.sqrt(3) / 2;
const COLUMNS = 5;
const ROWS = 4;

/** Row from the top and place in that row; odd rows are half a place further right */
type Spot = [row: number, place: number];

interface Diagram {
  piece: Spot;
  others: [Spot, SideColor][];
  moves: Spot[];
}

const STEP: Diagram = {
  piece: [2, 2],
  others: [],
  moves: [
    [1, 1],
    [1, 2],
    [2, 1],
    [2, 3],
    [3, 1],
    [3, 2],
  ],
};
const JUMPS: Diagram = {
  piece: [3, 0],
  others: [
    [[2, 1], 'black'],
    [[1, 2], 'green'],
    [[2, 3], 'red'],
  ],
  moves: [
    [1, 1],
    [1, 3],
    [3, 2],
  ],
};

const round = (size: number) => ({ width: size, height: size, borderRadius: size / 2 });

const Holes: React.FC<Diagram & { width: number }> = ({ piece, others, moves, width }) => {
  const unit = Math.floor(width / COLUMNS);
  const at = ([row, place]: Spot, size: number) => ({
    position: 'absolute' as const,
    left: (place + (row % 2 ? 1 : 0.5)) * unit - size / 2,
    top: (row * ROW + 0.6) * unit - size / 2,
  });
  const dot = (spot: Spot, size: number) => ({ ...at(spot, size), ...round(size) });
  const spots = Array.from({ length: ROWS }, (_, row) =>
    Array.from({ length: COLUMNS - (row % 2) }, (__, place): Spot => [row, place])
  ).flat();
  const marble = unit * 0.8;

  return (
    <View
      style={[styles.board, { width: COLUMNS * unit, height: ((ROWS - 1) * ROW + 1.2) * unit }]}
    >
      {spots.map(spot => (
        <View key={spot.join()} style={[styles.hole, dot(spot, unit * 0.3)]} />
      ))}
      {moves.map(spot => (
        <View key={`move-${spot.join()}`} style={[styles.move, dot(spot, unit * 0.45)]} />
      ))}
      {others.map(([spot, color]) => (
        <View key={`other-${spot.join()}`} style={at(spot, marble)}>
          <Marble color={color} size={marble} />
        </View>
      ))}
      <View style={[styles.move, dot(piece, unit * 0.98)]} />
      <View style={at(piece, marble)}>
        <Marble color="red" size={marble} />
      </View>
    </View>
  );
};

/** All ten in the corner they came for, with the way they went */
const Home: RuleCard['Picture'] = ({ height }) => {
  const unit = (height - 8) / STAR_HEIGHT;
  const side = SIDES[3][0];
  const isHome = new Set(side.goalHoles);
  const isStart = new Set(side.homeHoles);
  const arrow = unit * 5;
  return (
    <View style={{ width: STAR_WIDTH * unit, height: STAR_HEIGHT * unit }}>
      {HOLES.map(({ index }) => {
        const size = unit * (isHome.has(index) ? 0.9 : 0.4);
        const { x, y } = PLACES[index];
        const place = { left: x * unit - size / 2, top: y * unit - size / 2 };
        return isHome.has(index) ? (
          <View key={index} style={[styles.placed, place]}>
            <Marble color="red" size={size} />
          </View>
        ) : (
          <View
            key={index}
            style={[
              styles.placed,
              isStart.has(index) ? styles.start : styles.hole,
              round(size),
              place,
            ]}
          />
        );
      })}
      <View
        style={[
          styles.placed,
          styles.up,
          { left: (STAR_WIDTH * unit - arrow) / 2, top: (STAR_HEIGHT * unit - arrow) / 2 },
        ]}
      >
        <Icon name="down" size={arrow} color={COLORS.capture} />
      </View>
    </View>
  );
};

export const rules = (playerCount: number): GameRules => ({
  cards: [
    {
      line: '走到旁邊的空洞',
      spoken: '一次走一顆，走到旁邊的空洞',
      Picture: ({ width, height }) => <Holes {...STEP} width={Math.min(width, height * 1.3)} />,
    },
    {
      line: '隔一顆棋跳，能一直跳',
      spoken: '隔壁有棋，後面是空的，就能跳過去；跳完還能跳就可以繼續',
      Picture: ({ width, height }) => <Holes {...JUMPS} width={Math.min(width, height * 1.3)} />,
    },
    {
      line: '十顆先全到對面就贏',
      spoken: '十顆棋先全部走到對面的角就贏',
      Picture: Home,
    },
  ],
  details: [
    '誰的棋都能跳過，不會被吃',
    '對面的角圈著你的顏色',
    '到家的棋不能再出來',
    '別人的角可以跳過，不能停',
    ...(playerCount === 2 ? ['對手不肯走：角填滿，你過半也算'] : []),
    `每人 ${MOVES_PER_PLAYER} 步後比到家棋數`,
    '一樣多就比誰離得近',
    '誰先走用抽的',
  ],
});

const styles = StyleSheet.create({
  board: { borderRadius: 6, backgroundColor: COLORS.board },
  hole: { backgroundColor: COLORS.boardLine, opacity: 0.5 },
  start: { backgroundColor: '#C02A21', opacity: 0.45 },
  move: { backgroundColor: COLORS.select },
  placed: { position: 'absolute' },
  up: { transform: [{ rotate: '180deg' }] },
});
