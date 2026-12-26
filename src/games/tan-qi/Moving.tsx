/**
 * Moving - A piece that goes the way the film says, and what it does to the sand: played by the
 * phone's own animations, all on one clock
 */

import React from 'react';
import { Animated, Image, StyleSheet, View } from 'react-native';
import type { SideColor } from '../types';
import type { LastShot } from './engine';
import { BREAK_MS, DUST_MS, FLIGHT_MS, Film, OFF_MS } from './film';
import { Ground, circle } from './Ground';
import { TILT } from './layout';
import { BLAST_RADIUS, Spot } from './physics';
import { Below, Piece, placeOf } from './Piece';
import { CATAPULT, UNITS } from './units';

const DUST = require('./images/dust.png');
const RING_MS = 380;
/** How high a thrown one goes, in units */
const HIGHEST = 520;

/** What is being shown: the film, its clock, and how long before the piece goes */
export interface Showing {
  film: Film;
  shot: LastShot;
  time: Animated.Value;
  lead: number;
}

/** Through these values at these moments */
const curve = (time: Animated.Value, inputRange: number[], outputRange: number[]) =>
  time.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });

interface MovingProps {
  showing: Showing;
  piece: number;
  kind: number;
  color: SideColor;
  unit: number;
  isFacingLeft: boolean;
  toScreen: (spot: Spot) => Spot;
}

export const Moving: React.FC<MovingProps> = ({
  showing: { film, shot, time, lead },
  piece,
  toScreen,
  isFacingLeft,
  ...look
}) => {
  const { unit, kind, color } = look;
  const track = film.tracks[piece]!;
  const home = toScreen(track.spots[0]);
  const place = [styles.piece, placeOf(home, unit)];
  const figure = <Piece {...look} isFacingLeft={isFacingLeft} />;
  const isShot = piece === shot.piece;
  if (track.at.length === 1) {
    return (
      <View style={place}>
        <Below {...look} />
        {figure}
      </View>
    );
  }

  const way = track.spots.map(spot => {
    const [x, y] = toScreen(spot);
    return [x - home[0], y - home[1]];
  });
  const at = track.at.map(ms => ms + lead);
  const along = (axis: 0 | 1) =>
    curve(
      time,
      at,
      way.map(spot => spot[axis])
    );
  const breaks = track.falls === null ? null : track.falls + lead + OFF_MS;
  const up = [0, 0.51, 0.84, 1, 0.84, 0.51, 0];
  const lift =
    isShot && kind === CATAPULT
      ? curve(
          time,
          [0, 0.15, 0.3, 0.5, 0.7, 0.85, 1].map(part => lead + part * FLIGHT_MS),
          up.map(part => -part * HIGHEST * unit)
        )
      : 0;
  const end = way[way.length - 1];
  return (
    <>
      <Animated.View
        style={[
          place,
          {
            opacity: breaks === null ? 1 : curve(time, [breaks, breaks + 70], [1, 0]),
            transform: [{ translateX: along(0) }, { translateY: along(1) }],
          },
        ]}
      >
        <Below {...look} />
        <Animated.View style={{ transform: [{ translateY: lift }] }}>{figure}</Animated.View>
      </Animated.View>
      {breaks !== null && (
        <Shards
          at={[home[0] + end[0], home[1] + end[1]]}
          from={breaks}
          time={time}
          color={color}
          size={UNITS[kind].radius * unit}
        />
      )}
    </>
  );
};

/** Where every piece of a broken figure starts and ends, and how large it is: parts of the base */
const SHARDS: [x: number, y: number, dx: number, dy: number, size: number, tone: 0 | 1 | 2][] = [
  [-0.6, -0.2, -1.5, 0.5, 0.62, 0],
  [0.5, -0.1, 1.4, 0.7, 0.66, 1],
  [0, 0.1, 0.2, 1, 0.56, 0],
  [-0.3, -1.1, -1.1, -0.2, 0.44, 2],
  [0.4, -1.3, 1, -0.4, 0.4, 0],
  [0, -1.9, -0.4, -0.8, 0.38, 2],
  [0.2, -0.7, 0.7, 0.2, 0.34, 1],
];
const TONES: Record<SideColor, [string, string, string]> = {
  red: ['#C4302B', '#8C1C18', '#ECD7B4'],
  green: ['#3F9A63', '#23603D', '#ECD7B4'],
  black: ['#3F3A37', '#191716', '#ECD7B4'],
};

interface ShardsProps {
  at: Spot;
  /** The moment it breaks */
  from: number;
  time: Animated.Value;
  color: SideColor;
  /** Half the width of its base, in dp */
  size: number;
}

const Shards: React.FC<ShardsProps> = ({ at: [x, y], from, time, color, size }) => {
  const till = from + BREAK_MS;
  return (
    <>
      <Cloud at={[x, y]} from={from} time={time} across={size * 5} />
      {SHARDS.map(([ox, oy, dx, dy, part, tone], i) => {
        const across = part * size * 1.5;
        return (
          <Animated.View
            key={i}
            style={[
              styles.shard,
              {
                left: x + ox * size - across / 2,
                top: y + oy * size - across / 2,
                width: across,
                height: across * 0.8,
                backgroundColor: TONES[color][tone],
                opacity: curve(time, [from - 1, from, from + BREAK_MS * 0.6, till], [0, 1, 1, 0]),
                transform: [
                  { translateX: curve(time, [from, till], [0, dx * size]) },
                  {
                    // A little up, and down on the ground
                    translateY: curve(
                      time,
                      [from, from + BREAK_MS * 0.3, from + BREAK_MS * 0.75, till],
                      [0, (dy * 0.3 - 0.7) * size, (dy - oy * 0.6) * size, (dy - oy * 0.6) * size]
                    ),
                  },
                  {
                    rotate: time.interpolate({
                      inputRange: [from, till],
                      outputRange: ['20deg', `${20 + (i % 2 === 0 ? 1 : -1) * 170}deg`],
                      extrapolate: 'clamp',
                    }),
                  },
                ],
              },
            ]}
          />
        );
      })}
    </>
  );
};

interface CloudProps {
  at: Spot;
  from: number;
  time: Animated.Value;
  /** At its largest, in dp */
  across: number;
}

/** Sand that is thrown up and settles */
const Cloud: React.FC<CloudProps> = ({ at: [x, y], from, time, across }) => (
  <Animated.View
    style={[
      styles.piece,
      { left: x - across / 2, top: y - (across * TILT) / 2, width: across, height: across * TILT },
      {
        opacity: curve(time, [from, from + 90, from + DUST_MS], [0, 0.95, 0]),
        transform: [{ scale: curve(time, [from, from + DUST_MS], [0.45, 1]) }],
      },
    ]}
  >
    <Image source={DUST} fadeDuration={0} resizeMode="stretch" style={styles.whole} />
  </Animated.View>
);

interface EffectsProps {
  showing: Showing;
  unit: number;
  toScreen: (spot: Spot) => Spot;
}

/** The clouds behind the pieces, on the sand below them */
export const Clouds: React.FC<EffectsProps> = ({
  showing: { film, time, lead },
  unit,
  toScreen,
}) => (
  <>
    {film.dust.map(({ at, spot, size }, i) => (
      <Cloud
        key={i}
        at={toScreen(spot)}
        from={at + lead}
        time={time}
        across={(150 + 190 * size) * unit}
      />
    ))}
  </>
);

/** A ring for every knock, and a wide one where a thrown piece lands */
export const Rings: React.FC<EffectsProps> = ({
  showing: { film, time, lead },
  unit,
  toScreen,
}) => (
  <>
    {film.rings.map(({ at, spot, force, isBlast }, i) => {
      const radius = (isBlast ? BLAST_RADIUS + 60 : 60 + force * 120) * unit;
      const from = lead + at;
      return (
        <React.Fragment key={i}>
          {isBlast && (
            <Cloud at={toScreen(spot)} from={from} time={time} across={BLAST_RADIUS * 2.4 * unit} />
          )}
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              {
                opacity: curve(
                  time,
                  [from - 1, from, from + RING_MS],
                  [0, isBlast ? 1 : 0.45 + force * 0.55, 0]
                ),
              },
            ]}
          >
            <Ground at={toScreen(spot)} reach={radius}>
              <Animated.View
                style={[
                  circle(radius, radius),
                  styles.ring,
                  isBlast && styles.blast,
                  { transform: [{ scale: curve(time, [from, from + RING_MS], [0.25, 1]) }] },
                ]}
              />
            </Ground>
          </Animated.View>
        </React.Fragment>
      );
    })}
  </>
);

const styles = StyleSheet.create({
  piece: { position: 'absolute' },
  whole: { width: '100%', height: '100%' },
  shard: { position: 'absolute', borderRadius: 2 },
  ring: { borderWidth: 3, borderColor: '#FFF6E6' },
  blast: { borderWidth: 6 },
});
