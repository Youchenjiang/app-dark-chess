/**
 * DarkChessEmblem - Dark chess in one picture: a corner of the board with a hidden piece
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { COLORS } from '../ui/theme';
import { SampleDisc } from './PieceDisc';

/** Where the board's lines run, as a part of the size */
const LINES = [0.27, 0.63];

export const DarkChessEmblem: React.FC<{ size: number }> = ({ size }) => {
  const disc = size * 0.4;
  return (
    <View
      style={[
        styles.board,
        { width: size, height: size, borderRadius: size * 0.18, borderWidth: size * 0.05 },
      ]}
    >
      {LINES.map(at => (
        <React.Fragment key={at}>
          <View style={[styles.line, styles.across, { top: at * size }]} />
          <View style={[styles.line, styles.down, { left: at * size }]} />
        </React.Fragment>
      ))}
      <View style={[styles.piece, { left: size * 0.07, top: size * 0.07 }]}>
        <SampleDisc type="King" color="black" size={disc} />
      </View>
      <View style={[styles.piece, { left: size * 0.43, top: size * 0.07 }]}>
        <SampleDisc type="Rook" color="red" glyph="俥" size={disc} />
      </View>
      <View style={[styles.piece, { left: size * 0.25, top: size * 0.43 }]}>
        <SampleDisc type="Horse" color="black" glyph="馬" size={disc} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  board: { backgroundColor: COLORS.board, borderColor: COLORS.boardFrame },
  line: { position: 'absolute', backgroundColor: COLORS.boardLine, opacity: 0.55 },
  across: { left: 0, right: 0, height: 1 },
  down: { top: 0, bottom: 0, width: 1 },
  piece: { position: 'absolute' },
});
