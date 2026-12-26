/**
 * Aim - What one sees while a piece is pulled: the piece stays where it is, an arrow shows which
 * way it will go and how hard, and dots lead back to the finger
 */

import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Ground, circle } from './Ground';
import { BLAST_RADIUS, FLIGHT_LENGTH, FRICTION, Spot } from './physics';
import { CATAPULT, UNITS } from './units';

const ARROW = require('./images/arrow.png');

interface AimProps {
  /** Where the piece stands, on the screen */
  from: Spot;
  kind: number;
  /** From there to where it is pulled, in dp along the ground */
  pull: Spot;
  /** 0 to 1; 0 when it is too short to count */
  strength: number;
  /** dp for a full pull */
  fullPull: number;
  /** dp for one unit of the arena */
  unit: number;
  /** The ring lies on the sand below everybody; the arrow is seen above them */
  layer: 'ring' | 'arrow';
  /** Whether a finger holds it */
  isHeld?: boolean;
  testID?: string;
}

/** Between two dots, in dp */
const GAP = 9;
const DOT = 3.6;
/** Part of the way it would slide that is shown ahead of it */
const AHEAD = 0.55;
const FINGER = 17;

export const Aim: React.FC<AimProps> = ({
  from,
  kind,
  pull,
  strength,
  fullPull,
  unit,
  layer,
  isHeld = false,
  testID,
}) => {
  const { radius, speed } = UNITS[kind];
  const foot = radius * unit;
  const ring = Math.max(foot + 26, fullPull * 0.7);
  const length = Math.sqrt(pull[0] ** 2 + pull[1] ** 2);
  const way: Spot = length > 0 ? [-pull[0] / length, -pull[1] / length] : [0, -1];
  const isThrown = kind === CATAPULT;
  const far =
    unit * (isThrown ? strength * FLIGHT_LENGTH : ((strength * speed) ** 2 / FRICTION / 2) * AHEAD);
  const tip = foot + 8 + strength * (ring - foot - 8);
  const arrow = tip - foot * 0.6;
  const wide = 18 + strength * 8;
  const reach = Math.max(ring, far + BLAST_RADIUS * unit, fullPull + FINGER) + 4;
  const dots = (start: number, end: number, sign: 1 | -1, look: object) =>
    Array.from({ length: Math.max(0, Math.floor((end - start) / GAP)) }, (_, i) => {
      const at = (start + (i + 0.5) * GAP) * sign;
      return (
        <View
          key={`${sign}-${i}`}
          style={[circle(reach, DOT / 2, [way[0] * at, way[1] * at]), look]}
        />
      );
    });
  if (layer === 'ring') {
    return (
      <Ground at={from} reach={reach}>
        <View style={[circle(reach, ring), styles.ring]} />
        {strength > 0 && isThrown && (
          <View
            style={[
              circle(reach, BLAST_RADIUS * unit, [way[0] * far, way[1] * far]),
              styles.landing,
            ]}
          />
        )}
      </Ground>
    );
  }
  return (
    <Ground at={from} reach={reach} testID={testID}>
      {dots(foot + 3, length - (isHeld ? FINGER : 0), -1, styles.back)}
      {strength > 0 && (
        <>
          {dots(tip + 4, far, 1, styles.ahead)}
          <Image
            source={ARROW}
            fadeDuration={0}
            resizeMode="stretch"
            style={{
              position: 'absolute',
              left: reach + way[0] * (tip - arrow / 2) - arrow / 2,
              top: reach + way[1] * (tip - arrow / 2) - wide / 2,
              width: arrow,
              height: wide,
              transform: [{ rotate: `${Math.atan2(way[1], way[0])}rad` }],
            }}
          />
        </>
      )}
      {isHeld && length > foot && (
        <View
          style={[circle(reach, FINGER, [-way[0] * length, -way[1] * length]), styles.finger]}
        />
      )}
    </Ground>
  );
};

const styles = StyleSheet.create({
  ring: {
    borderWidth: 2,
    borderColor: '#FFC21F',
    backgroundColor: 'rgba(255, 226, 130, 0.22)',
  },
  back: { backgroundColor: '#FFF6D2', borderWidth: 0.5, borderColor: '#8A5A14' },
  ahead: { backgroundColor: 'rgba(122, 74, 33, 0.6)' },
  landing: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#B4530A',
    backgroundColor: 'rgba(255, 194, 31, 0.16)',
  },
  finger: {
    borderWidth: 2,
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
});
