/**
 * Rules - The pieces in pictures, what is different with three sides, and the rest behind a press
 */

import React, { useState } from 'react';
import { Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Button } from '../../components/Button';
import { Move, MoveDiagram } from '../../components/MoveDiagram';
import { COLORS, MAX_READING_SCALE } from '../../ui/theme';
import { Disc } from './Disc';
import { CHARIOT, QUIET_LIMIT, reachOf, toCell } from './engine';
import { getGeometry, toIndex } from './geometry';
import { placePoints } from './place';

const STEPS: Move['moves'] = [
  [2, 1],
  [2, 3],
  [1, 2],
  [3, 2],
];
const SLANTS: Move['moves'] = [
  [1, 1],
  [3, 1],
  [1, 3],
  [3, 3],
];
const LINES: Move['moves'] = [...STEPS, [2, 0], [2, 4], [0, 2], [4, 2]];

const MOVES: Move[] = [
  { name: '俥', glyph: '俥', color: 'red', moves: LINES, spoken: '直線走多遠都行' },
  {
    name: '炮',
    glyph: '炮',
    color: 'red',
    moves: LINES.filter(([file]) => file < 3),
    screen: [3, 2],
    target: [4, 2],
    spoken: '直線走多遠都行，吃子要剛好隔一顆棋',
  },
  {
    name: '傌',
    glyph: '傌',
    color: 'red',
    moves: [
      [1, 0],
      [3, 0],
      [0, 1],
      [4, 1],
      [0, 3],
      [4, 3],
      [1, 4],
      [3, 4],
    ],
    spoken: '走日字，直的那一步有棋就走不了',
  },
  {
    name: '相',
    glyph: '相',
    color: 'red',
    moves: [
      [0, 0],
      [4, 0],
      [0, 4],
      [4, 4],
    ],
    spoken: '斜走兩步，中間有棋就走不了，不能過河',
  },
  { name: '仕', glyph: '仕', color: 'red', moves: SLANTS, spoken: '在九宮裡斜走一步' },
  { name: '帥', glyph: '帥', color: 'red', moves: STEPS, spoken: '在九宮裡直走一步' },
  { name: '兵', glyph: '兵', color: 'red', moves: [[2, 1]], spoken: '往前走一步' },
  {
    name: '過河兵',
    glyph: '兵',
    color: 'red',
    moves: [
      [2, 1],
      [1, 2],
      [3, 2],
    ],
    spoken: '過河後也能往左右走一步，不能後退',
  },
];

const THREE_SIDED = {
  short: ['將死誰，誰的棋就歸你', '留到最後的人贏'],
  more: [
    '帥將王不能直接吃，要讓他逃不掉',
    '輪到你還擋不住將軍，就出局',
    '兩家同時將軍，棋歸下一個輪到的那家',
    '沒被將軍但無棋可走，也出局',
    '收來的兵卒，照原來的方向走',
  ],
};
const TWO_SIDED = { short: ['將死對手就贏'], more: ['對手無棋可走，也算贏'] };
const ALWAYS = [
  '仕和帥不出九宮，相不過河',
  '馬腳、象眼有棋就走不過去',
  '帥將王不能隔空對望',
  '不能靠一直將軍重複同樣的局面',
  `連續 ${QUIET_LIMIT} 步沒人吃子，和棋`,
  '同樣的局面出現三次，和棋',
];

export const Rules: React.FC<{ playerCount: number }> = ({ playerCount }) => {
  const [showsMore, setShowsMore] = useState(false);
  const width = Math.min(useWindowDimensions().width - 80, 380);
  const cell = Math.min(15, Math.floor((width - 27) / 20));
  const { short, more } = playerCount === 3 ? THREE_SIDED : TWO_SIDED;

  return (
    <View style={styles.rules}>
      {short.map(line => (
        <Text maxFontSizeMultiplier={MAX_READING_SCALE} key={line} style={styles.short}>
          {line}
        </Text>
      ))}
      {playerCount === 3 && <MiddleFile width={Math.min(170, width)} />}
      {showsMore ? (
        <>
          <View style={styles.moves}>
            {MOVES.map(move => (
              <MoveDiagram key={move.name} move={move} cell={cell} />
            ))}
          </View>
          <View>
            {[...more, ...ALWAYS].map(line => (
              <Text maxFontSizeMultiplier={MAX_READING_SCALE} key={line} style={styles.more}>
                {line}
              </Text>
            ))}
          </View>
        </>
      ) : (
        <Button label="走法和細節" onPress={() => setShowsMore(true)} />
      )}
    </View>
  );
};

/** A chariot on the middle file, which runs on into both rivals' boards */
const MiddleFile: React.FC<{ width: number }> = ({ width }) => {
  const placing = placePoints(3, 0, width, width * 1.2);
  const from = toIndex(0, 2, 4);
  const board = new Array<number>(placing.spots.length).fill(0);
  board[from] = toCell(0, 0, CHARIOT);
  const file = reachOf(getGeometry(3), board, from).filter(to => to % 9 === 4);
  const piece = placing.spacing * 1.7;
  const dot = placing.spacing * 0.6;
  return (
    <View style={styles.example}>
      <View
        accessible
        accessibilityLabel="中間那條線通往兩家，走到中央可以選一邊"
        style={[styles.board, { width: placing.width, height: placing.height }]}
      >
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
            styles.piece,
            { left: placing.spots[from].x - piece / 2, top: placing.spots[from].y - piece / 2 },
          ]}
        >
          <Disc cell={board[from]} size={piece} />
        </View>
      </View>
      <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.caption}>
        中線通往兩家
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  rules: { gap: 12 },
  short: { fontSize: 17, fontWeight: 'bold', textAlign: 'center', color: COLORS.text },
  example: { alignItems: 'center', gap: 4 },
  board: { borderRadius: 6, overflow: 'hidden', backgroundColor: COLORS.board },
  lines: { position: 'absolute', width: '100%', height: '100%' },
  dot: { position: 'absolute', backgroundColor: COLORS.move },
  piece: { position: 'absolute' },
  caption: { fontSize: 14, color: COLORS.text },
  moves: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: 9,
    rowGap: 12,
  },
  more: { fontSize: 16, lineHeight: 26, color: COLORS.text },
});
