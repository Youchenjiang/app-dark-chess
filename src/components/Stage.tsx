/**
 * Stage - A short scene that plays over and over: pieces that go from one place to the next
 *
 * A scene is a number of moments. Every actor says where it is at each of them, and one clock
 * runs through them all, so nothing can get out of step. While the scene does not play, it shows
 * the one moment that explains the most.
 */

import React, { createContext, useContext, useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View, ViewStyle } from 'react-native';

const MOVE_MS = 520;
/** Between two moments; the last one stays longer */
const REST_MS = 380;
const LAST_MS = 1300;
const CURTAIN_MS = 220;

/** Across and down: pixels, or places on a board when the stage has a `unit` */
export type Spot = [number, number];

interface Scene {
  time: Animated.Value;
  last: number;
  toPixels: (place: number) => number;
}
const SceneContext = createContext<Scene | null>(null);

interface StageProps {
  width: number;
  height: number;
  /** Distance between two places of a board; places count from 0 */
  unit?: number;
  moments: number;
  /** Pause between two moments, for scenes of many small steps */
  rest?: number;
  isPlaying: boolean;
  /** The moment to show while it does not play */
  still: number;
  style?: ViewStyle;
  children: React.ReactNode;
}

export const Stage: React.FC<StageProps> = ({
  width,
  height,
  unit,
  moments,
  rest = REST_MS,
  isPlaying,
  still,
  style,
  children,
}) => {
  const time = useRef(new Animated.Value(still)).current;
  const curtain = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!isPlaying) {
      time.setValue(still);
      curtain.setValue(1);
      return;
    }
    let isOn = true;
    let scene: Animated.CompositeAnimation;
    const fade = (toValue: number) =>
      Animated.timing(curtain, { toValue, duration: CURTAIN_MS, useNativeDriver: true });
    const play = () => {
      time.setValue(0);
      const steps = Array.from({ length: moments - 1 }, (_, i) => [
        Animated.delay(rest),
        Animated.timing(time, {
          toValue: i + 1,
          duration: MOVE_MS,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]).flat();
      scene = Animated.sequence([fade(1), ...steps, Animated.delay(LAST_MS), fade(0)]);
      scene.start(({ finished }) => {
        if (finished && isOn) play();
      });
    };
    play();
    return () => {
      isOn = false;
      scene.stop();
    };
  }, [isPlaying, moments, rest, still, time, curtain]);

  const toPixels = (place: number) => (unit ? (place + 0.5) * unit : place);
  return (
    <SceneContext.Provider value={{ time, last: moments - 1, toPixels }}>
      <View style={[{ width, height }, style]}>
        <Animated.View style={[styles.all, { opacity: curtain }]}>{children}</Animated.View>
      </View>
    </SceneContext.Provider>
  );
};

interface ActorProps {
  /** Where its middle is: always there, or once per moment (the last one goes on) */
  at: Spot | Spot[];
  size: number;
  /** As wide as it is high when left out */
  height?: number;
  /** The moment by which it is there, or no longer there */
  comes?: number;
  goes?: number;
  /** The moment by which it is out of the game, and pale */
  fades?: number;
  /** The moment by which this side is turned up, or turned away */
  turnsUp?: number;
  turnsAway?: number;
  /** The moments at which it stands out */
  grows?: number[];
  children: React.ReactNode;
}

const PALE = 0.4;
/** While it is off the board, and while it stands out */
const RAISED = 1.14;
const GROWN = 1.18;

export const Actor: React.FC<ActorProps> = ({
  at,
  size,
  height = size,
  comes,
  goes,
  fades,
  turnsUp,
  turnsAway,
  grows = [],
  children,
}) => {
  const { time, last, toPixels } = useContext(SceneContext)!;
  /** Through these values at these times */
  const curve = (points: [time: number, value: number][]) =>
    points.every(([, value]) => value === points[0][1])
      ? points[0][1]
      : time.interpolate({
          inputRange: points.map(([when]) => when),
          outputRange: points.map(([, value]) => value),
          extrapolate: 'clamp',
        });

  const spots = (Array.isArray(at[0]) ? at : [at]) as Spot[];
  const moments = Array.from({ length: last + 1 }, (_, i) => i);
  const spotAt = (moment: number) => spots[Math.min(moment, spots.length - 1)];
  const along = (axis: 0 | 1, half: number) =>
    curve(moments.map(i => [i, toPixels(spotAt(i)[axis]) - half]));
  const sizeAt = (moment: number) => (grows.includes(moment) ? GROWN : 1);
  // Picked up half way to the next place
  const heights = moments.flatMap((i): [number, number][] => {
    const isMoving = i < last && spotAt(i).join() !== spotAt(i + 1).join();
    return i === last || !isMoving
      ? [[i, sizeAt(i)]]
      : [
          [i, sizeAt(i)],
          [i + 0.5, RAISED],
        ];
  });

  // Whoever is taken leaves only when the other one arrives
  const presence =
    comes !== undefined
      ? curve([
          [comes - 0.3, 0],
          [comes, 1],
        ])
      : goes !== undefined
        ? curve([
            [goes - 0.3, 1],
            [goes, 0],
          ])
        : fades !== undefined
          ? curve([
              [fades - 0.3, 1],
              [fades, PALE],
            ])
          : 1;
  const turn =
    turnsUp !== undefined
      ? curve([
          [turnsUp - 0.5, 0],
          [turnsUp, 1],
        ])
      : turnsAway !== undefined
        ? curve([
            [turnsAway - 1, 1],
            [turnsAway - 0.5, 0],
          ])
        : 1;

  return (
    <Animated.View
      style={[
        styles.actor,
        {
          width: size,
          height,
          opacity: presence,
          transform: [
            { translateX: along(0, size / 2) },
            { translateY: along(1, height / 2) },
            { scale: curve(heights) },
            { scaleX: turn },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  all: { ...StyleSheet.absoluteFillObject },
  actor: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
});
