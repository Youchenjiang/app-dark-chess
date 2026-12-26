/**
 * How to play, for the cards one swipes through
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon } from '../../components/IconButton';
import { Actor, Spot as Pixels, Stage } from '../../components/Stage';
import { COLORS, FACTION_INK } from '../../ui/theme';
import type { GameRules, PictureProps, SideColor } from '../types';
import { Marble } from './Marble';
import { getDrawing } from './drawing';
import { SIZES, Star, getStar } from './star';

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

/** All of them go to the corner on the other side, row by row */
const Home: React.FC<PictureProps & { star: Star }> = ({ star, height, isPlaying }) => {
  const drawing = getDrawing(star);
  const { places } = drawing;
  const unit = (height - 8) / drawing.height;
  const side = star.sides[3][0];
  const isGoal = new Set(side.goalHoles);
  const isStart = new Set(side.homeHoles);
  const spotOf = (index: number): Pixels => [places[index].x * unit, places[index].y * unit];
  const marble = unit * 0.9;
  const arrow = unit * 5;
  // Whoever stands in front goes first, and all the way to the point
  const byHeight = (holes: readonly number[]) =>
    [...holes].sort((a, b) => places[a].y - places[b].y || places[a].x - places[b].x);
  const [from, to] = [byHeight(side.homeHoles), byHeight(side.goalHoles)];
  const groupOf = (i: number) => Math.floor(i / 3.4);
  const moments = groupOf(from.length - 1) + 2;

  return (
    <Stage
      width={drawing.width * unit}
      height={drawing.height * unit}
      moments={moments}
      rest={80}
      still={moments - 2}
      isPlaying={isPlaying}
    >
      {star.holes.map(({ index }) => {
        const isRed = isGoal.has(index) || isStart.has(index);
        const size = unit * (isRed ? 0.6 : 0.4);
        return (
          <Actor key={index} at={spotOf(index)} size={size}>
            <View style={[isRed ? styles.corner : styles.hole, round(size)]} />
          </Actor>
        );
      })}
      <Actor at={[(drawing.width * unit) / 2, (drawing.height * unit) / 2]} size={arrow}>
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

/** Numbers of pieces, in words */
const COUNTS: Record<number, string> = { 6: '六', 10: '十' };

export function rules(playerCount: number, variant?: string): GameRules {
  const star = getStar(SIZES.find(size => size === variant) ?? SIZES[0]);
  const count = COUNTS[star.piecesPerPlayer];
  // Where somebody else starts in a goal, they might never leave it
  const canBeBlocked = playerCount === 2 || star.size === 'small';
  return {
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
        line: `${count}顆先全到對面就贏`,
        spoken: `${count}顆棋先全部走到對面的角就贏`,
        Picture: size => <Home {...size} star={star} />,
      },
    ],
    details: [
      '誰的棋都能跳過，不會被吃',
      '對面的角圈著你的顏色',
      '到家的棋不能再出來',
      '別人的角可以跳過，不能停',
      ...(canBeBlocked ? ['對手不肯走：角填滿，你過半也算'] : []),
      `每人 ${star.movesPerPlayer} 步後比到家棋數`,
      '一樣多就比誰離得近',
      '誰先走用抽的',
    ],
  };
}

const styles = StyleSheet.create({
  board: { borderRadius: 6, backgroundColor: COLORS.board },
  hole: { backgroundColor: COLORS.boardLine, opacity: 0.5 },
  corner: { backgroundColor: FACTION_INK.red, opacity: 0.35 },
  move: { backgroundColor: COLORS.select },
  picked: { alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.select },
  up: { transform: [{ rotate: '180deg' }] },
});
