/**
 * ReachPicture - One small board, and under it the pieces: a press shows how that one goes
 */

import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { COLORS } from '../ui/theme';
import { Move, MoveScene } from './MoveScene';
import { SampleDisc } from './PieceDisc';

const GAP = 12;
const LARGEST = 42;

interface ReachPictureProps {
  moves: Move[];
  width: number;
  height: number;
  isPlaying: boolean;
}

export const ReachPicture: React.FC<ReachPictureProps> = ({ moves, width, height, isPlaying }) => {
  const [shown, setShown] = useState(0);
  const place = Math.min(LARGEST, Math.floor(width / moves.length));
  const cell = Math.floor((height - place - GAP) / 5);

  return (
    <View style={styles.picture}>
      {/* A new scene for each piece, from its beginning */}
      <MoveScene key={shown} move={moves[shown]} cell={cell} isPlaying={isPlaying} />
      <View style={styles.pieces}>
        {moves.map((move, i) => (
          <Pressable
            key={move.name}
            accessibilityRole="button"
            accessibilityLabel={move.name}
            accessibilityState={{ selected: i === shown }}
            onPress={() => setShown(i)}
            hitSlop={{ top: 6, bottom: 6 }}
            style={[
              styles.piece,
              { width: place, height: place, borderRadius: place / 2 },
              i === shown && styles.shown,
            ]}
          >
            <SampleDisc type="King" color={move.color} glyph={move.glyph} size={place - 8} />
          </Pressable>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  picture: { alignItems: 'center', gap: GAP },
  pieces: { flexDirection: 'row' },
  piece: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2.5,
    borderColor: 'transparent',
  },
  shown: { borderColor: COLORS.select },
});
