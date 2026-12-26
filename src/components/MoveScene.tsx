/**
 * MoveScene - A small board on which one piece goes where it can, and takes what it can
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { FactionColor } from '../core/types';
import { COLORS } from '../ui/theme';
import { Icon } from './IconButton';
import { SampleDisc } from './PieceDisc';
import { Actor, Spot, Stage } from './Stage';

/** Places it visits, which are enough to see how it moves */
const MOST_VISITS = 3;

interface Disc {
  glyph: string;
  color: FactionColor;
}

export interface Move {
  /** Every piece that moves this way */
  name: string;
  glyph: string;
  color: FactionColor;
  /** Column and row; the piece starts in the middle, at 2, 2 */
  moves: Spot[];
  /** What a cannon jumps over, or what is in the way; face down without `between` */
  screen?: Spot;
  between?: Disc;
  /** What it takes in the end, a black horse without `taken` */
  target?: Spot;
  taken?: Disc;
  /** Where it cannot go, and how far it gets on the way there */
  blocked?: Spot[];
  tries?: Spot;
  /** Read out in place of the scene */
  spoken: string;
}

const MIDDLE: Spot = [2, 2];
const HORSE: Disc = { glyph: '馬', color: 'black' };

/** The farthest place in every direction, and of those a few all around */
function pickVisits(moves: Spot[]): Spot[] {
  const farthest = new Map<string, Spot>();
  moves.forEach(spot => {
    const [across, down] = [spot[0] - 2, spot[1] - 2];
    const direction = Math.atan2(down, across).toFixed(2);
    const before = farthest.get(direction);
    const isFarther =
      !before || Math.hypot(before[0] - 2, before[1] - 2) < Math.hypot(across, down);
    if (isFarther) farthest.set(direction, spot);
  });
  const all = [...farthest.values()];
  const step = Math.max(1, all.length / MOST_VISITS);
  return all.filter((_, i) => i % step < 1).slice(0, MOST_VISITS);
}

interface MoveSceneProps {
  move: Move;
  cell: number;
  isPlaying: boolean;
}

export const MoveScene: React.FC<MoveSceneProps> = ({ move, cell, isPlaying }) => {
  const { screen, between, target, taken = HORSE, blocked = [], tries } = move;
  const path: Spot[] = [MIDDLE];
  if (tries) path.push(tries, MIDDLE);
  const visits = pickVisits(move.moves).slice(0, target ? 1 : tries ? 2 : MOST_VISITS);
  visits.forEach(spot => path.push(spot, MIDDLE));
  if (target) path.push(target);
  else if (path.length > 1) path.pop();
  const end = path.length - 1;
  const piece = cell * 0.96;

  return (
    <View
      accessible={!!move.name}
      accessibilityLabel={move.name ? `${move.name}：${move.spoken}` : undefined}
    >
      <GridStage
        columns={5}
        rows={5}
        cell={cell}
        moments={path.length}
        isPlaying={isPlaying}
        still={0}
      >
        {move.moves.map(spot => (
          <Dot key={spot.join()} at={spot} cell={cell} />
        ))}
        {blocked.map(spot => (
          <Actor key={spot.join()} at={spot} size={cell * 0.6}>
            <Icon name="close" size={cell * 0.6} color={COLORS.capture} />
          </Actor>
        ))}
        {screen && (
          <Actor at={screen} size={piece}>
            <SampleDisc type="King" color="black" {...between} size={piece} />
          </Actor>
        )}
        {target && <Prey at={target} goes={end} cell={cell} {...taken} />}
        <Actor at={path} size={piece}>
          <SampleDisc type="King" color={move.color} glyph={move.glyph} size={piece} />
        </Actor>
      </GridStage>
    </View>
  );
};

/** A place it can go to, as on the real board */
export const Dot: React.FC<{ at: Spot; cell: number; comes?: number }> = ({ cell, ...rest }) => {
  const size = cell * 0.42;
  return (
    <Actor size={size} {...rest}>
      <View style={[styles.dot, { width: size, height: size, borderRadius: size / 2 }]} />
    </Actor>
  );
};

interface PreyProps extends Disc {
  at: Spot;
  goes: number;
  cell: number;
}

/** A piece with the red ring around it, until it is taken */
export const Prey: React.FC<PreyProps> = ({ at, goes, cell, ...disc }) => {
  const size = cell * 1.14;
  return (
    <Actor at={at} goes={goes} size={size}>
      <View style={[styles.prey, { width: size, height: size, borderRadius: size / 2 }]}>
        <SampleDisc type="King" {...disc} size={cell * 0.94} />
      </View>
    </Actor>
  );
};

interface GridStageProps extends Omit<React.ComponentProps<typeof Stage>, 'width' | 'height'> {
  columns: number;
  rows: number;
  cell: number;
}

/** A stage with the lines of a board, on which pieces stand where lines cross */
export const GridStage: React.FC<GridStageProps> = ({ columns, rows, cell, children, ...rest }) => (
  <View style={[styles.board, { width: columns * cell, height: rows * cell }]}>
    {Array.from({ length: rows }, (_, i) => (
      <View
        key={`row-${i}`}
        style={[
          styles.line,
          { left: cell / 2, top: (i + 0.5) * cell, width: (columns - 1) * cell, height: 1 },
        ]}
      />
    ))}
    {Array.from({ length: columns }, (_, i) => (
      <View
        key={`column-${i}`}
        style={[
          styles.line,
          { top: cell / 2, left: (i + 0.5) * cell, height: (rows - 1) * cell, width: 1 },
        ]}
      />
    ))}
    <Stage width={columns * cell} height={rows * cell} unit={cell} {...rest}>
      {children}
    </Stage>
  </View>
);

const styles = StyleSheet.create({
  board: { borderRadius: 6, backgroundColor: COLORS.board },
  line: { position: 'absolute', backgroundColor: COLORS.boardLine, opacity: 0.5 },
  dot: { backgroundColor: COLORS.move },
  prey: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2.5,
    borderColor: COLORS.capture,
  },
});
