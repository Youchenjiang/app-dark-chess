/**
 * How to play, for the cards one swipes through
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon } from '../../components/IconButton';
import { Actor, Spot as Pixels, Stage } from '../../components/Stage';
import { COLORS, FACTION_INK } from '../../ui/theme';
import type { GameRules, PictureProps, RuleCard, SideColor } from '../types';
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
  others: [Spot, SideColor][];
  moves: Spot[];
  /** Where the marble goes, one after another */
  path: Spot[];
}

const STEP: Diagram = {
  others: [],
  moves: [
    [1, 1],
    [1, 2],
    [2, 1],
    [2, 3],
    [3, 1],
    [3, 2],
  ],
  path: [
    [2, 2],
    [1, 2],
    [2, 2],
    [3, 1],
    [2, 2],
    [2, 1],
  ],
};
const JUMPS: Diagram = {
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
  path: [
    [3, 0],
    [1, 1],
    [1, 3],
    [3, 2],
  ],
};

const round = (size: number) => ({ width: size, height: size, borderRadius: size / 2 });

const Holes: React.FC<PictureProps & Diagram> = ({
  width,
  height,
  isPlaying,
  others,
  moves,
  path,
}) => {
  const unit = Math.floor(Math.min(width / COLUMNS, height / ((ROWS - 1) * ROW + 1.2)));
  const spotOf = ([row, place]: Spot): Pixels => [
    (place + (row % 2 ? 1 : 0.5)) * unit,
    (row * ROW + 0.6) * unit,
  ];
  const spots = Array.from({ length: ROWS }, (_, row) =>
    Array.from({ length: COLUMNS - (row % 2) }, (__, place): Spot => [row, place])
  ).flat();
  const marble = unit * 0.8;
  const [hole, dot] = [unit * 0.3, unit * 0.45];

  return (
    <Stage
      width={COLUMNS * unit}
      height={((ROWS - 1) * ROW + 1.2) * unit}
      style={styles.board}
      moments={path.length}
      still={0}
      isPlaying={isPlaying}
    >
      {spots.map(spot => (
        <Actor key={spot.join()} at={spotOf(spot)} size={hole}>
          <View style={[styles.hole, round(hole)]} />
        </Actor>
      ))}
      {moves.map(spot => (
        <Actor key={`move-${spot.join()}`} at={spotOf(spot)} size={dot}>
          <View style={[styles.move, round(dot)]} />
        </Actor>
      ))}
      {others.map(([spot, color]) => (
        <Actor key={`other-${spot.join()}`} at={spotOf(spot)} size={marble}>
          <Marble color={color} size={marble} />
        </Actor>
      ))}
      <Actor at={path.map(spotOf)} size={unit * 0.98}>
        <View style={[styles.picked, round(unit * 0.98)]}>
          <Marble color="red" size={marble} />
        </View>
      </Actor>
    </Stage>
  );
};

/** All ten go to the corner on the other side, row by row */
const Home: RuleCard['Picture'] = ({ height, isPlaying }) => {
  const unit = (height - 8) / STAR_HEIGHT;
  const side = SIDES[3][0];
  const isGoal = new Set(side.goalHoles);
  const isStart = new Set(side.homeHoles);
  const spotOf = (index: number): Pixels => [PLACES[index].x * unit, PLACES[index].y * unit];
  const marble = unit * 0.9;
  const arrow = unit * 5;
  // Whoever stands in front goes first, and all the way to the point
  const byHeight = (holes: readonly number[]) =>
    [...holes].sort((a, b) => PLACES[a].y - PLACES[b].y || PLACES[a].x - PLACES[b].x);
  const [from, to] = [byHeight(side.homeHoles), byHeight(side.goalHoles)];
  const groupOf = (i: number) => Math.floor(i / 3.4);
  const moments = groupOf(from.length - 1) + 2;

  return (
    <Stage
      width={STAR_WIDTH * unit}
      height={STAR_HEIGHT * unit}
      moments={moments}
      rest={80}
      still={2}
      isPlaying={isPlaying}
    >
      {HOLES.map(({ index }) => {
        const isRed = isGoal.has(index) || isStart.has(index);
        const size = unit * (isRed ? 0.6 : 0.4);
        return (
          <Actor key={index} at={spotOf(index)} size={size}>
            <View style={[isRed ? styles.corner : styles.hole, round(size)]} />
          </Actor>
        );
      })}
      <Actor at={[(STAR_WIDTH * unit) / 2, (STAR_HEIGHT * unit) / 2]} size={arrow}>
        <View style={styles.up}>
          <Icon name="down" size={arrow} color={COLORS.capture} />
        </View>
      </Actor>
      {from.map((hole, i) => (
        <Actor
          key={hole}
          at={Array.from({ length: moments }, (_, moment) =>
            spotOf(moment > groupOf(i) ? to[i] : hole)
          )}
          size={marble}
        >
          <Marble color="red" size={marble} />
        </Actor>
      ))}
    </Stage>
  );
};

export const rules = (playerCount: number): GameRules => ({
  cards: [
    {
      line: '走到旁邊的空洞',
      spoken: '一次走一顆，走到旁邊的空洞',
      Picture: size => <Holes {...size} {...STEP} />,
    },
    {
      line: '隔一顆棋跳，能一直跳',
      spoken: '隔壁有棋，後面是空的，就能跳過去；跳完還能跳就可以繼續',
      Picture: size => <Holes {...size} {...JUMPS} />,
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
  corner: { backgroundColor: FACTION_INK.red, opacity: 0.35 },
  move: { backgroundColor: COLORS.select },
  picked: { alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.select },
  up: { transform: [{ rotate: '180deg' }] },
});
