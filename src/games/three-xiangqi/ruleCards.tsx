/**
 * How to play, for the cards one swipes through
 */

import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Icon } from '../../components/IconButton';
import { Move, MoveDiagram } from '../../components/MoveDiagram';
import { ReachPicture } from '../../components/ReachPicture';
import { Out, WinnerPicture } from '../../components/WinnerPicture';
import { COLORS } from '../../ui/theme';
import type { GameRules, RuleCard } from '../types';
import { Disc } from './Disc';
import { CHARIOT, GENERAL, HORSE, QUIET_LIMIT, reachOf, toCell } from './engine';
import { getGeometry, toIndex } from './geometry';
import { placePoints } from './place';

const STEPS: Move['moves'] = [
  [2, 1],
  [2, 3],
  [1, 2],
  [3, 2],
];
const LINES: Move['moves'] = [...STEPS, [2, 0], [2, 4], [0, 2], [4, 2]];
const HORSE_MOVES: Move['moves'] = [
  [1, 0],
  [3, 0],
  [0, 1],
  [0, 3],
  [1, 4],
  [3, 4],
  [4, 1],
  [4, 3],
];

const MOVES: Move[] = [
  { name: '帥將王', glyph: '帥', color: 'red', moves: STEPS, spoken: '在九宮裡直走一步' },
  {
    name: '仕士',
    glyph: '仕',
    color: 'red',
    moves: [
      [1, 1],
      [3, 1],
      [1, 3],
      [3, 3],
    ],
    spoken: '在九宮裡斜走一步',
  },
  {
    name: '相象',
    glyph: '相',
    color: 'red',
    moves: [
      [0, 0],
      [4, 0],
      [0, 4],
      [4, 4],
    ],
    spoken: '斜走兩步，不能過河',
  },
  { name: '俥車', glyph: '俥', color: 'red', moves: LINES, spoken: '直線走多遠都行' },
  { name: '傌馬', glyph: '傌', color: 'red', moves: HORSE_MOVES, spoken: '走日字' },
  {
    name: '炮包',
    glyph: '炮',
    color: 'red',
    moves: LINES.filter(([file]) => file < 3),
    screen: [3, 2],
    between: { glyph: '卒', color: 'black' },
    target: [4, 2],
    spoken: '直線走多遠都行，吃子要剛好隔一顆棋',
  },
  { name: '兵卒', glyph: '兵', color: 'red', moves: [[2, 1]], spoken: '往前走一步' },
];

const reach: RuleCard = {
  line: '點棋子，看怎麼走',
  Picture: size => <ReachPicture moves={MOVES} {...size} />,
};

const blocked: RuleCard = {
  line: '馬腳、象眼會被擋住',
  spoken: '馬直走的那一步有棋，就跳不過去；象斜走的中間有棋也一樣',
  Picture: ({ height }) => (
    <MoveDiagram
      hidesName
      cell={Math.floor(height / 5.2)}
      move={{
        name: '',
        glyph: '傌',
        color: 'red',
        moves: HORSE_MOVES.filter(([file]) => file < 4),
        screen: [3, 2],
        between: { glyph: '卒', color: 'black' },
        spoken: '',
      }}
    />
  ),
};

/** A chariot on the middle file, which runs on into both rivals' boards */
const middleFile: RuleCard = {
  line: '中間那條線通往兩家',
  spoken: '中間那條線通往兩家，走到中央可以選一邊',
  Picture: ({ width, height }) => {
    const placing = placePoints(3, 0, width, height);
    const from = toIndex(0, 2, 4);
    const board = new Array<number>(placing.spots.length).fill(0);
    board[from] = toCell(0, 0, CHARIOT);
    const file = reachOf(getGeometry(3), board, from).filter(to => to % 9 === 4);
    const piece = placing.spacing * 1.7;
    const dot = placing.spacing * 0.6;
    return (
      <View style={[styles.board, { width: placing.width, height: placing.height }]}>
        <Image source={placing.layout.lines} resizeMode="stretch" style={styles.lines} />
        {file.map(to => (
          <View
            key={to}
            style={[
              styles.dot,
              {
                left: placing.spots[to].x - dot / 2,
                top: placing.spots[to].y - dot / 2,
                width: dot,
                height: dot,
                borderRadius: dot / 2,
              },
            ]}
          />
        ))}
        <View
          style={[
            styles.placed,
            { left: placing.spots[from].x - piece / 2, top: placing.spots[from].y - piece / 2 },
          ]}
        >
          <Disc cell={board[from]} size={piece} />
        </View>
      </View>
    );
  },
};

const inherit: RuleCard = {
  line: '將死誰，誰的棋就歸你',
  spoken: '將死黑方，黑方的車和馬就變成你的',
  Picture: ({ height }) => {
    const size = Math.floor(height * 0.27);
    return (
      <View style={styles.column}>
        <Out size={size}>
          <Disc cell={toCell(1, 1, GENERAL)} size={size} />
        </Out>
        {[CHARIOT, HORSE].map(kind => (
          <View key={kind} style={styles.row}>
            <Disc cell={toCell(1, 1, kind)} size={size} />
            <Icon name="next" size={28} color={COLORS.textMuted} />
            <Disc cell={toCell(0, 1, kind)} size={size} />
          </View>
        ))}
      </View>
    );
  },
};

const drawGeneral = (side: number) => {
  const draw = (size: number) => <Disc cell={toCell(side, side, GENERAL)} size={size} />;
  return draw;
};
const wins = (line: string, others: number[]): RuleCard => ({
  line,
  spoken: line,
  Picture: ({ height }) => (
    <WinnerPicture height={height} winner={drawGeneral(0)} others={others.map(drawGeneral)} />
  ),
});

const PLACES = ['帥將王和仕士不出九宮', '相象不過河', '兵卒過河後能往左右走'];
const LIMITS = [
  '帥將王不能隔空對望',
  '一直將軍，不能重複同樣局面',
  `${QUIET_LIMIT} 步沒人吃子就和棋`,
  '同樣的局面出現三次也和棋',
];

export const rules = (playerCount: number): GameRules =>
  playerCount === 3
    ? {
        cards: [reach, blocked, middleFile, inherit, wins('留到最後的人贏', [1, 2])],
        details: [
          ...PLACES,
          '收來的兵卒照原方向走',
          '不能直接吃帥將王',
          '輪到你還擋不住將軍就出局',
          '沒棋可走也出局',
          '兩家一起將軍，棋歸下一家',
          ...LIMITS,
        ],
      }
    : {
        cards: [reach, blocked, wins('將死對手就贏', [1])],
        details: [...PLACES, '對手沒棋可走，也算你贏', ...LIMITS],
      };

const styles = StyleSheet.create({
  board: { borderRadius: 6, overflow: 'hidden', backgroundColor: COLORS.board },
  lines: { position: 'absolute', width: '100%', height: '100%' },
  dot: { position: 'absolute', backgroundColor: COLORS.move },
  placed: { position: 'absolute' },
  column: { alignItems: 'center', gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
