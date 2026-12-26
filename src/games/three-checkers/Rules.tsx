/**
 * Rules - How to play: three small pictures and two lines, the rest behind a press
 */

import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '../../components/Button';
import { COLORS, MAX_READING_SCALE } from '../../ui/theme';
import type { SideColor } from '../types';
import { MOVES_PER_PLAYER } from './engine';
import { Marble } from './Marble';

/** Three pictures beside each other on a 360 dp wide phone */
const UNIT = 17;
const ROW = Math.sqrt(3) / 2;
const COLUMNS = 5;
const ROWS = 4;

/** Row from the top and place in that row; odd rows are half a place further right */
type Spot = [row: number, place: number];

interface Diagram {
  name: string;
  spoken: string;
  piece: Spot;
  others: [Spot, SideColor][];
  moves: Spot[];
}

const DIAGRAMS: Diagram[] = [
  {
    name: '走一步',
    spoken: '走到旁邊的空洞',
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
  },
  {
    name: '跳過去',
    spoken: '隔壁有棋，後面是空的，就能跳過去',
    piece: [3, 1],
    others: [[[2, 2], 'black']],
    moves: [[1, 2]],
  },
  {
    name: '一直跳',
    spoken: '跳完還能跳就可以繼續跳',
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
  },
];

const SHORT = ['十顆先全部到對面的角就贏', '誰的棋都能跳過，不會被吃'];

const details = (playerCount: number) => [
  '對面的角圈著你的顏色',
  '到家的棋不能再出來',
  '別人的角可以跳過，不能停',
  ...(playerCount === 2 ? ['對手賴著不走時，角填滿、你的過半也算到家'] : []),
  `每人 ${MOVES_PER_PLAYER} 步還沒分出勝負，比到家的棋，再比誰離得近`,
  '誰先走用抽的',
];

export const Rules: React.FC<{ playerCount: number }> = ({ playerCount }) => {
  const [showsMore, setShowsMore] = useState(false);
  return (
    <View style={styles.rules}>
      <View style={styles.diagrams}>
        {DIAGRAMS.map(diagram => (
          <Picture key={diagram.name} {...diagram} />
        ))}
      </View>
      {SHORT.map(line => (
        <Text key={line} maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.short}>
          {line}
        </Text>
      ))}
      {showsMore ? (
        <View>
          {details(playerCount).map(line => (
            <Text key={line} maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.more}>
              {line}
            </Text>
          ))}
        </View>
      ) : (
        <Button label="勝負和細節" onPress={() => setShowsMore(true)} />
      )}
    </View>
  );
};

const Picture: React.FC<Diagram> = ({ name, spoken, piece, others, moves }) => {
  const at = ([row, place]: Spot, size: number) => ({
    position: 'absolute' as const,
    left: (place + (row % 2 ? 1 : 0.5)) * UNIT - size / 2,
    top: (row * ROW + 0.6) * UNIT - size / 2,
  });
  const dot = (spot: Spot, size: number) => ({
    ...at(spot, size),
    width: size,
    height: size,
    borderRadius: size / 2,
  });
  const spots = Array.from({ length: ROWS }, (_, row) =>
    Array.from({ length: COLUMNS - (row % 2) }, (__, place): Spot => [row, place])
  ).flat();

  return (
    <View accessible accessibilityLabel={`${name}：${spoken}`} style={styles.diagram}>
      <View style={styles.board}>
        {spots.map(spot => (
          <View key={spot.join()} style={[styles.hole, dot(spot, UNIT * 0.34)]} />
        ))}
        {moves.map(spot => (
          <View key={`move-${spot.join()}`} style={[styles.move, dot(spot, UNIT * 0.52)]} />
        ))}
        {others.map(([spot, color]) => (
          <View key={`other-${spot.join()}`} style={at(spot, UNIT * 0.9)}>
            <Marble color={color} size={UNIT * 0.9} />
          </View>
        ))}
        <View style={[styles.picked, dot(piece, UNIT * 1.2)]} />
        <View style={at(piece, UNIT * 0.9)}>
          <Marble color="red" size={UNIT * 0.9} />
        </View>
      </View>
      <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.name}>
        {name}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  rules: { gap: 12 },
  diagrams: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  diagram: { alignItems: 'center', gap: 3 },
  board: {
    width: COLUMNS * UNIT,
    height: ((ROWS - 1) * ROW + 1.2) * UNIT,
    borderRadius: 6,
    backgroundColor: COLORS.board,
  },
  hole: { backgroundColor: COLORS.boardLine, opacity: 0.5 },
  move: { backgroundColor: COLORS.select },
  picked: { backgroundColor: COLORS.select },
  name: { fontSize: 14, textAlign: 'center', color: COLORS.text },
  short: { fontSize: 17, fontWeight: 'bold', textAlign: 'center', color: COLORS.text },
  more: { fontSize: 16, lineHeight: 26, color: COLORS.text },
});
