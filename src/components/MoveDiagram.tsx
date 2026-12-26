/**
 * MoveDiagram - A small board that shows where one piece can go, with the marks used in the game
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FactionColor } from '../core/types';
import { COLORS, MAX_READING_SCALE } from '../ui/theme';
import { SampleDisc } from './PieceDisc';

const LINES = 5;

/** Column and row, 0 to 4, with the piece itself in the middle at 2, 2 */
type Spot = [number, number];

export interface Move {
  /** Below the board: every piece that moves this way */
  name: string;
  glyph: string;
  color: FactionColor;
  moves: Spot[];
  /** What a cannon jumps over, and what it takes */
  screen?: Spot;
  target?: Spot;
  /** What it jumps over; face down when left out */
  between?: { glyph: string; color: FactionColor };
  /** What stands there; a black horse when left out */
  taken?: { glyph: string; color: FactionColor };
  /** Read out in place of the picture */
  spoken: string;
}

interface MoveDiagramProps {
  move: Move;
  cell?: number;
  hidesName?: boolean;
}

export const MoveDiagram: React.FC<MoveDiagramProps> = ({ move, cell = 17, hidesName }) => {
  const taken = move.taken ?? { glyph: '馬', color: 'black' };
  const at = ([col, row]: Spot, size: number) => ({
    position: 'absolute' as const,
    left: (col + 0.5) * cell - size / 2,
    top: (row + 0.5) * cell - size / 2,
  });
  // On a very small board the piece it is about stands out
  const piece = cell * (cell < 24 ? 1.3 : 1);
  const mark = cell * 0.5;
  const steps = Array.from({ length: LINES }, (_, i) => i);

  return (
    <View
      accessible
      accessibilityLabel={`${move.name}：${move.spoken}`}
      style={[styles.diagram, { width: LINES * cell }]}
    >
      <View style={[styles.board, { width: LINES * cell, height: LINES * cell }]}>
        {steps.map(i => (
          <React.Fragment key={i}>
            <View
              style={[
                styles.line,
                { left: cell / 2, top: (i + 0.5) * cell, width: (LINES - 1) * cell, height: 1 },
              ]}
            />
            <View
              style={[
                styles.line,
                { top: cell / 2, left: (i + 0.5) * cell, height: (LINES - 1) * cell, width: 1 },
              ]}
            />
          </React.Fragment>
        ))}
        {move.moves.map(spot => (
          <View
            key={spot.join()}
            style={[
              styles.move,
              { width: mark, height: mark, borderRadius: mark / 2 },
              at(spot, mark),
            ]}
          />
        ))}
        <View style={at([2, 2], piece)}>
          <SampleDisc type="King" color={move.color} glyph={move.glyph} size={piece} />
        </View>
        {move.screen && (
          <View style={at(move.screen, cell)}>
            <SampleDisc type="King" color="black" {...move.between} size={cell} />
          </View>
        )}
        {move.target && (
          <View
            style={[
              styles.target,
              { width: cell * 1.2, height: cell * 1.2, borderRadius: cell * 0.6 },
              at(move.target, cell * 1.2),
            ]}
          >
            <SampleDisc type="Horse" {...taken} size={cell} />
          </View>
        )}
      </View>
      {!hidesName && (
        <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.name}>
          {move.name}
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  diagram: { alignItems: 'center', gap: 3 },
  board: { borderRadius: 6, backgroundColor: COLORS.board },
  line: { position: 'absolute', backgroundColor: COLORS.boardLine, opacity: 0.5 },
  move: { backgroundColor: COLORS.move },
  target: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: COLORS.capture,
  },
  name: { fontSize: 14, textAlign: 'center', color: COLORS.text },
});
