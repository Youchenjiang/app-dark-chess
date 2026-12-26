/**
 * Piece - A small figure on a thick round base. The base has the colour of its side.
 *
 * The pictures are our own; the box is larger than the figure, so that the spot it stands on is
 * right in its middle, also when it looks the other way.
 */

import React from 'react';
import { Image, ImageSourcePropType, StyleSheet, View } from 'react-native';
import { useSideMarks } from '../../ui/sideMarks';
import type { SideColor } from '../types';
import { Ground, circle } from './Ground';
import type { Spot } from './physics';
import { UNITS } from './units';

/** In the order of the kinds */
const PICTURES: Record<SideColor, ImageSourcePropType[]> = {
  red: [
    require('./images/general-red.png'),
    require('./images/rider-red.png'),
    require('./images/elephant-red.png'),
    require('./images/catapult-red.png'),
    require('./images/soldier-red.png'),
  ],
  green: [
    require('./images/general-green.png'),
    require('./images/rider-green.png'),
    require('./images/elephant-green.png'),
    require('./images/catapult-green.png'),
    require('./images/soldier-green.png'),
  ],
  black: [
    require('./images/general-black.png'),
    require('./images/rider-black.png'),
    require('./images/elephant-black.png'),
    require('./images/catapult-black.png'),
    require('./images/soldier-black.png'),
  ],
};

/** Size of a picture, and the spot the figure stands on, in units of the arena */
const PICTURE = { width: 330, height: 363, x: 159.5, y: 275 };
const BOX = { width: 344, height: 560 };

/** Of the box around a piece, in dp */
export const boxOf = (unit: number) => ({ width: BOX.width * unit, height: BOX.height * unit });
/** The same as a style, for a piece on a spot of the screen */
export const placeOf = ([x, y]: Spot, unit: number) => {
  const { width, height } = boxOf(unit);
  return { left: x - width / 2, top: y - height / 2, width, height };
};

interface PieceProps {
  kind: number;
  color: SideColor;
  /** dp for one unit of the arena */
  unit: number;
  isFacingLeft?: boolean;
}

export const Piece: React.FC<PieceProps> = React.memo(
  ({ kind, color, unit, isFacingLeft = false }) => (
    <View style={[boxOf(unit), isFacingLeft && styles.left]}>
      <Image
        source={PICTURES[color][kind]}
        fadeDuration={0}
        style={{
          position: 'absolute',
          left: (BOX.width / 2 - PICTURE.x) * unit,
          top: (BOX.height / 2 - PICTURE.y) * unit,
          width: PICTURE.width * unit,
          height: PICTURE.height * unit,
        }}
      />
    </View>
  )
);
Piece.displayName = 'Piece';

interface BelowProps {
  kind: number;
  color: SideColor;
  unit: number;
  /** A ring around it: yellow for whoever may be pulled, pale for the last one that went */
  ring?: 'own' | 'last' | null;
}

/** On the ground under a piece: its shadow, its ring, and the mark of its side if one wants marks */
export const Below: React.FC<BelowProps> = React.memo(({ kind, color, unit, ring = null }) => {
  const hasMark = useSideMarks() && color !== 'red';
  const { width, height } = boxOf(unit);
  const radius = UNITS[kind].radius * unit;
  const reach = radius + 12;
  return (
    <Ground at={[width / 2, height / 2]} reach={reach}>
      <View style={[circle(reach, radius * 1.12, [radius * 0.22, radius * 0.42]), styles.shadow]} />
      {ring && <View style={[circle(reach, radius + 4, [0, 3]), styles.ring, styles[ring]]} />}
      {hasMark && (
        <View
          style={[
            circle(reach, radius + 8, [0, 3]),
            styles.mark,
            color === 'green' && styles.dashed,
          ]}
        />
      )}
    </Ground>
  );
});
Below.displayName = 'Below';

const styles = StyleSheet.create({
  left: { transform: [{ scaleX: -1 }] },
  shadow: { backgroundColor: 'rgba(74, 44, 14, 0.3)' },
  ring: { borderWidth: 2.5 },
  own: { borderColor: '#FFC21F' },
  last: { borderColor: 'rgba(255, 246, 230, 0.9)' },
  mark: { borderWidth: 2, borderColor: '#3B2A1A' },
  dashed: { borderStyle: 'dashed' },
});
