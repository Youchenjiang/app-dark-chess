/**
 * Board - The arena. Pull one of your pieces back with a finger and let go.
 *
 * A shot is played as a film: worked out at once, then shown by the phone's own animations, so it
 * runs smoothly even while the app thinks about something else.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  GestureResponderEvent,
  Platform,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { COLORS } from '../../ui/theme';
import type { BoardProps } from '../types';
import { Arena } from './Arena';
import { Action, LEAST_PULL, LastShot, State, isFenced, playerCountOf, radiusIn } from './engine';
import { FALL_MS, FLIGHT_MS, Film, SNAP_MS, WIND_UP_MS, filmOf, leadOf } from './film';
import { layoutFor } from './layout';
import { BLAST_RADIUS, FULL_PULL, Spot } from './physics';
import { Piece } from './Piece';
import { sidesOf } from './sides';
import { Sling } from './Sling';
import { CATAPULT, kindOf, ownerOf, unitOf } from './units';

/** A finger this near to a piece means that piece, in dp */
const NEAR = 34;
/** The line in front of a piece at a full pull, as a part of the arena's radius */
const AIM = 0.75;
const RING_MS = 320;
const HIGHEST = 1.7;

/** In a browser a pull would otherwise scroll or reload the page */
const NO_SCROLLING = Platform.OS === 'web' ? ({ touchAction: 'none' } as ViewStyle) : null;

interface Pull {
  piece: number;
  /** Where the finger came down */
  finger: Spot;
  /** From there, in dp on the screen, at most a full pull */
  way: Spot;
}

/** What is being shown: the film, its clock, and where it was pulled to by hand, if it was */
interface Showing {
  film: Film;
  shot: LastShot;
  time: Animated.Value;
  lead: number;
  isByHand: boolean;
}

export const Board: React.FC<BoardProps<State, Action>> = ({
  state,
  player,
  viewer,
  suggestion,
  width,
  height,
  onAction,
  onHint,
}) => {
  const { spots, count, last, round, radius } = state;
  const playerCount = playerCountOf(state);
  const layout = useMemo(
    () => layoutFor(width, height, playerCount, viewer ?? 0),
    [width, height, playerCount, viewer]
  );
  const { unit, fullPull, toScreen, turn, turnBack } = layout;
  const sides = sidesOf(playerCount);

  // Only what was just played is shown, not what an undo or a review brings back
  const seenCount = useRef(count);
  const letGoAt = useRef(-1);
  const showing = useMemo((): Showing | null => {
    const isNew = last !== null && count === seenCount.current + 1;
    seenCount.current = count;
    if (!isNew) return null;
    const isByHand = letGoAt.current === count;
    return {
      film: filmOf(last),
      shot: last,
      time: new Animated.Value(0),
      lead: leadOf(isByHand),
      isByHand,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  const [doneCount, setDoneCount] = useState(count);
  const isOver = showing === null || doneCount === count;

  useEffect(() => {
    if (!showing) return;
    const { time, film, lead } = showing;
    const animation = Animated.timing(time, {
      toValue: lead + film.ms,
      duration: lead + film.ms,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished) setDoneCount(count);
    });
    return () => animation.stop();
  }, [showing, count]);

  const [pull, setPull] = useState<Pull | null>(null);
  const held = useRef<Pull | null>(null);
  const hold = (next: Pull | null) => {
    held.current = next;
    setPull(next);
  };
  const canPull = player !== null && isOver;
  useEffect(() => {
    if (!canPull) hold(null);
  }, [canPull, count]);

  const strengthOf = (way: Spot) => {
    const part = Math.sqrt(way[0] ** 2 + way[1] ** 2) / fullPull;
    return part * FULL_PULL < LEAST_PULL ? 0 : Math.min(1, part);
  };
  const hint = pull
    ? strengthOf(pull.way) > 0
      ? unitOf(pull.piece).skill
      : '往後拉，再放開'
    : canPull && !suggestion && count < playerCount
      ? '按住棋子往後拉'
      : null;
  useEffect(() => onHint(hint), [hint, onHint]);

  const start = ({
    nativeEvent: { locationX, locationY, pageX, pageY },
  }: GestureResponderEvent) => {
    if (player === null || !canPull) return;
    let nearest: { piece: number; distance: number } | null = null;
    spots.forEach((spot, piece) => {
      if (!spot || ownerOf(piece) !== player) return;
      const [x, y] = toScreen(spot);
      const distance = Math.sqrt((x - locationX) ** 2 + (y - locationY) ** 2);
      const limit = Math.max(NEAR, unitOf(piece).radius * unit + 10);
      if (distance <= limit && (!nearest || distance < nearest.distance)) {
        nearest = { piece, distance };
      }
    });
    const found = nearest as { piece: number } | null;
    if (found) hold({ piece: found.piece, finger: [pageX, pageY], way: [0, 0] });
  };
  const move = ({ nativeEvent: { pageX, pageY } }: GestureResponderEvent) => {
    const now = held.current;
    if (!now) return;
    const [dx, dy] = [pageX - now.finger[0], pageY - now.finger[1]];
    const length = Math.sqrt(dx * dx + dy * dy);
    const part = length > fullPull ? fullPull / length : 1;
    hold({ ...now, way: [dx * part, dy * part] });
  };
  const letGo = () => {
    const now = held.current;
    hold(null);
    if (!now || !canPull || strengthOf(now.way) === 0) return;
    const [dx, dy] = turnBack(now.way);
    // A little less than full, so that whole numbers never come out longer
    const scale = (FULL_PULL - 1) / fullPull;
    letGoAt.current = count + 1;
    onAction({ piece: now.piece, dx: Math.round(-dx * scale), dy: Math.round(-dy * scale) });
  };

  /** From where it stands to where it was pulled for a shot, in dp */
  const pullOf = ({ dx, dy }: Action): Spot => {
    const [x, y] = turn([dx, dy]);
    return [(-x * fullPull) / FULL_PULL, (-y * fullPull) / FULL_PULL];
  };

  const film = isOver ? null : showing;
  const sand = film ? film.shot : { radius, isFenced: isFenced(state) };
  const nextRadius = radiusIn(round + 1);
  const shown = film ? film.shot.spots : spots;
  // The one that flies is above the others, and so is the one that is pulled
  const top = film ? film.shot.piece : (pull?.piece ?? suggestion?.piece ?? null);
  const order = shown
    .map((_, piece) => piece)
    .sort((a, b) => Number(a === top) - Number(b === top));
  const lastPiece = !film && last && spots[last.piece] ? last.piece : null;

  return (
    <View
      testID="arena-board"
      style={[{ width, height }, NO_SCROLLING]}
      onStartShouldSetResponder={() => canPull}
      onMoveShouldSetResponder={() => false}
      onResponderTerminationRequest={() => false}
      onResponderGrant={start}
      onResponderMove={move}
      onResponderRelease={letGo}
      onResponderTerminate={() => hold(null)}
    >
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Arena
          middle={layout.middle}
          unit={unit}
          radius={sand.radius}
          isFenced={sand.isFenced}
          nextRadius={nextRadius < sand.radius ? nextRadius : null}
        />

        {film && !film.isByHand && (
          <WindUp showing={film}>
            <Sling
              from={toScreen(film.shot.spots[film.shot.piece]!)}
              pull={pullOf(film.shot)}
              strength={Math.sqrt(film.shot.dx ** 2 + film.shot.dy ** 2) / FULL_PULL}
              size={unitOf(film.shot.piece).radius * 2 * unit}
              reach={1000 * unit * AIM}
            />
          </WindUp>
        )}
        {pull && (
          <Sling
            testID="sling"
            from={toScreen(spots[pull.piece]!)}
            pull={pull.way}
            strength={strengthOf(pull.way)}
            size={unitOf(pull.piece).radius * 2 * unit}
            reach={1000 * unit * AIM}
          />
        )}
        {!pull && !film && suggestion && spots[suggestion.piece] && (
          <Sling
            testID={`suggested-${suggestion.piece}`}
            from={toScreen(spots[suggestion.piece]!)}
            pull={pullOf(suggestion)}
            strength={Math.sqrt(suggestion.dx ** 2 + suggestion.dy ** 2) / FULL_PULL}
            size={unitOf(suggestion.piece).radius * 2 * unit}
            reach={1000 * unit * AIM}
          />
        )}

        {order.map(piece => {
          const spot = shown[piece];
          if (!spot) return null;
          const size = unitOf(piece).radius * 2 * unit;
          const [x, y] = toScreen(spot);
          const isOwn = canPull && ownerOf(piece) === player;
          const [ox, oy] =
            pull?.piece === piece
              ? pull.way
              : !pull && !film && suggestion?.piece === piece
                ? pullOf(suggestion)
                : [0, 0];
          const picture = (
            <>
              <View
                style={[styles.shadow, { width: size, height: size, borderRadius: size / 2 }]}
              />
              {(isOwn || piece === lastPiece) && (
                <View
                  style={[
                    isOwn ? styles.own : styles.last,
                    { width: size + 8, height: size + 8, borderRadius: size / 2 + 4 },
                  ]}
                />
              )}
              <Piece word={unitOf(piece).word} color={sides[ownerOf(piece)]} size={size} />
            </>
          );
          const place = { left: x - size / 2, top: y - size / 2, width: size, height: size };
          return film ? (
            <Moving
              key={piece}
              showing={film}
              piece={piece}
              place={place}
              toScreen={toScreen}
              pulled={pullOf(film.shot)}
            >
              {picture}
            </Moving>
          ) : (
            <View
              key={piece}
              testID={`piece-${piece}`}
              accessibilityLabel={unitOf(piece).word}
              style={[styles.piece, place, { transform: [{ translateX: ox }, { translateY: oy }] }]}
            >
              {picture}
            </View>
          );
        })}

        {film?.film.rings.map(({ at, spot, force, isBlast }, i) => {
          const size = (isBlast ? BLAST_RADIUS + 90 : 60 + force * 130) * 2 * unit;
          const [x, y] = toScreen(spot);
          const from = film.lead + at;
          return (
            <Animated.View
              key={i}
              style={[
                styles.ring,
                { left: x - size / 2, top: y - size / 2, width: size, height: size },
                { borderRadius: size / 2, borderWidth: isBlast ? 5 : 3 },
                {
                  opacity: film.time.interpolate({
                    inputRange: [from - 1, from, from + RING_MS],
                    outputRange: [0, isBlast ? 0.95 : 0.35 + force * 0.6, 0],
                    extrapolate: 'clamp',
                  }),
                  transform: [
                    {
                      scale: film.time.interpolate({
                        inputRange: [from, from + RING_MS],
                        outputRange: [0.25, 1],
                        extrapolate: 'clamp',
                      }),
                    },
                  ],
                },
              ]}
            />
          );
        })}
      </View>
    </View>
  );
};

/** The bands of somebody else's shot, there until it is let go */
const WindUp: React.FC<{ showing: Showing; children: React.ReactNode }> = ({
  showing: { time },
  children,
}) => (
  <Animated.View
    style={[
      StyleSheet.absoluteFill,
      {
        opacity: time.interpolate({
          inputRange: [WIND_UP_MS * 0.4, WIND_UP_MS * 0.7, WIND_UP_MS, WIND_UP_MS + SNAP_MS],
          outputRange: [0, 1, 1, 0],
          extrapolate: 'clamp',
        }),
      },
    ]}
  >
    {children}
  </Animated.View>
);

interface MovingProps {
  showing: Showing;
  piece: number;
  place: { left: number; top: number; width: number; height: number };
  toScreen: (spot: Spot) => Spot;
  /** Where the one that shoots is pulled to, in dp from its place */
  pulled: Spot;
  children: React.ReactNode;
}

/** A piece that goes the way the film says */
const Moving: React.FC<MovingProps> = ({ showing, piece, place, toScreen, pulled, children }) => {
  const { film, shot, time, lead, isByHand } = showing;
  const track = film.tracks[piece]!;
  const isShot = piece === shot.piece;
  if (!isShot && track.at.length === 1)
    return <View style={[styles.piece, place]}>{children}</View>;

  const [homeX, homeY] = [place.left + place.width / 2, place.top + place.height / 2];
  const way = track.spots.map((spot): Spot => {
    const [x, y] = toScreen(spot);
    return [x - homeX, y - homeY];
  });
  const at = track.at.map(ms => ms + lead);
  if (isShot) {
    way.unshift(pulled);
    at.unshift(lead - SNAP_MS);
    if (!isByHand) {
      way.unshift([0, 0], pulled);
      at.unshift(0, WIND_UP_MS * 0.7);
    }
  } else {
    at.unshift(0);
    way.unshift([0, 0]);
  }
  const along = (axis: 0 | 1) =>
    time.interpolate({
      inputRange: at,
      outputRange: way.map(spot => spot[axis]),
      extrapolate: 'clamp',
    });

  const falls = track.falls === null ? null : track.falls + lead;
  const isThrown = isShot && kindOf(piece) === CATAPULT;
  const height = isThrown
    ? time.interpolate({
        inputRange: [0, 0.15, 0.3, 0.5, 0.7, 0.85, 1].map(part => lead + part * FLIGHT_MS),
        outputRange: [0, 0.51, 0.84, 1, 0.84, 0.51, 0].map(up => 1 + up * (HIGHEST - 1)),
        extrapolate: 'clamp',
      })
    : 1;
  const sinks =
    falls === null
      ? 1
      : time.interpolate({
          inputRange: [falls, falls + FALL_MS],
          outputRange: [1, 0.45],
          extrapolate: 'clamp',
        });
  return (
    <Animated.View
      style={[
        styles.piece,
        place,
        {
          opacity:
            falls === null
              ? 1
              : time.interpolate({
                  inputRange: [falls + FALL_MS * 0.35, falls + FALL_MS],
                  outputRange: [1, 0],
                  extrapolate: 'clamp',
                }),
          transform: [
            { translateX: along(0) },
            { translateY: along(1) },
            { scale: height },
            { scale: sinks },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  piece: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  shadow: {
    position: 'absolute',
    top: 3,
    left: 2,
    backgroundColor: 'rgba(70, 40, 10, 0.28)',
  },
  own: { position: 'absolute', borderWidth: 2.5, borderColor: COLORS.select },
  last: { position: 'absolute', borderWidth: 2, borderColor: 'rgba(255, 246, 230, 0.85)' },
  ring: { position: 'absolute', borderColor: '#FFF6E6' },
});
