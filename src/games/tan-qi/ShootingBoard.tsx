/**
 * ShootingBoard - The arena while everybody shoots. Pull back from one of your pieces and let go.
 *
 * A shot is played as a film: worked out at once, then shown by the phone's own animations, so it
 * runs smoothly even while the app thinks about something else.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, GestureResponderEvent, StyleSheet, Text, View } from 'react-native';
import { COLORS } from '../../ui/theme';
import type { BoardProps } from '../types';
import { Aim } from './Aim';
import { Arena, Fence } from './Arena';
import { LEAST_PULL, State, isFenced, playerCountOf, radiusIn } from './engine';
import { WIND_UP_MS, filmOf, leadOf } from './film';
import { NO_SCROLLING, TALLEST, TILT, isFacingLeft, layoutFor } from './layout';
import { Clouds, Moving, Rings, Showing } from './Moving';
import { FULL_PULL, Shot, Spot } from './physics';
import { Below, Piece, placeOf } from './Piece';
import { sidesOf } from './sides';
import { UNITS, ownerOf } from './units';

/** A finger this near to a figure means that piece, in dp */
const NEAR = 34;

interface Pull {
  piece: number;
  /** Where the finger came down */
  finger: Spot;
  /** From there, in dp along the ground, at most a full pull */
  way: Spot;
}

export const ShootingBoard: React.FC<BoardProps<State, Shot>> = ({
  state,
  player,
  viewer,
  suggestion,
  width,
  height,
  onAction,
  onHint,
}) => {
  const { spots, kinds, count, last, round, radius } = state;
  const playerCount = playerCountOf(state);
  const seat = viewer ?? 0;
  const layout = useMemo(
    () => layoutFor(width, height, playerCount, seat),
    [width, height, playerCount, seat]
  );
  const { unit, middle, fullPull, toScreen, turn, turnBack } = layout;
  const sides = sidesOf(playerCount);

  // Only what was just played is shown, not what an undo or a review brings back
  const seenCount = useRef(count);
  const letGoAt = useRef(-1);
  const showing = useMemo((): Showing | null => {
    const isNew = last !== null && count === seenCount.current + 1;
    seenCount.current = count;
    if (!isNew) return null;
    return {
      film: filmOf(last, kinds),
      shot: last,
      time: new Animated.Value(0),
      lead: leadOf(letGoAt.current === count),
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
      ? UNITS[kinds[pull.piece]].skill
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
      const [x, foot] = toScreen(spot);
      // People touch the figure rather than its base
      const y = foot - TALLEST * 0.35 * unit;
      const distance = Math.sqrt((x - locationX) ** 2 + (y - locationY) ** 2);
      if (distance <= NEAR && (!nearest || distance < nearest.distance)) {
        nearest = { piece, distance };
      }
    });
    const found = nearest as { piece: number } | null;
    if (found) hold({ piece: found.piece, finger: [pageX, pageY], way: [0, 0] });
  };
  const move = ({ nativeEvent: { pageX, pageY } }: GestureResponderEvent) => {
    const now = held.current;
    if (!now) return;
    const [dx, dy] = [pageX - now.finger[0], (pageY - now.finger[1]) / TILT];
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
    // -0 would not survive its way to another phone
    const whole = (part: number) => Math.round(-part * scale) + 0;
    onAction({ piece: now.piece, dx: whole(dx), dy: whole(dy) });
  };

  const film = isOver ? null : showing;
  const sand = film ? film.shot : { radius, isFenced: isFenced(state) };
  const nextRadius = radiusIn(round + 1);
  const shown = film ? film.shot.spots : spots;
  const lastPiece = !film && last && spots[last.piece] ? last.piece : null;

  /** Whoever is nearer to us stands before the others: where they end up, while they move */
  const order = shown
    .flatMap((spot, piece) => {
      if (!spot) return [];
      const track = film?.film.tracks[piece];
      const end = track ? track.spots[track.spots.length - 1] : spot;
      return [{ piece, y: toScreen(end)[1] }];
    })
    .sort((a, b) => a.y - b.y);

  /** What the pull looks like: ours, the one that is suggested, or the one that is shown */
  const aim = (layer: 'ring' | 'arrow') => {
    const look = { layer, fullPull, unit };
    if (pull) {
      return (
        <Aim
          {...look}
          testID="aim"
          from={toScreen(spots[pull.piece]!)}
          kind={kinds[pull.piece]}
          pull={pull.way}
          strength={strengthOf(pull.way)}
          isHeld
        />
      );
    }
    const shot = film ? (film.lead > 0 ? film.shot : null) : suggestion;
    const from = shot && shown[shot.piece];
    if (!shot || !from) return null;
    const { piece, dx, dy } = shot;
    const [x, y] = turn([dx, dy]);
    const known = (
      <Aim
        {...look}
        testID={film ? undefined : `suggested-${piece}`}
        from={toScreen(from)}
        kind={kinds[piece]}
        pull={[(-x * fullPull) / FULL_PULL, (-y * fullPull) / FULL_PULL]}
        strength={Math.sqrt(dx * dx + dy * dy) / FULL_PULL}
      />
    );
    if (!film) return known;
    const opacity = film.time.interpolate({
      inputRange: [0, WIND_UP_MS * 0.3, WIND_UP_MS, WIND_UP_MS + 80],
      outputRange: [0, 1, 1, 0],
      extrapolate: 'clamp',
    });
    return <Animated.View style={[StyleSheet.absoluteFill, { opacity }]}>{known}</Animated.View>;
  };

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
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.whole]}>
        <Arena
          {...{ width, height, middle, unit }}
          radius={sand.radius}
          nextRadius={nextRadius < sand.radius ? nextRadius : null}
        />
        <Text allowFontScaling={false} style={styles.round}>
          {`第 ${round} 輪`}
        </Text>
        {sand.isFenced && <Fence {...{ middle, unit }} radius={sand.radius} isNear={false} />}

        {aim('ring')}
        {film && <Clouds showing={film} unit={unit} toScreen={toScreen} />}
        {order.map(({ piece }) => {
          const look = { kind: kinds[piece], color: sides[ownerOf(piece)], unit };
          const isLeft = isFacingLeft(piece, seat, playerCount);
          if (film) {
            return (
              <Moving
                key={piece}
                {...look}
                showing={film}
                piece={piece}
                isFacingLeft={isLeft}
                toScreen={toScreen}
              />
            );
          }
          const isOwn = canPull && ownerOf(piece) === player;
          return (
            <View
              key={piece}
              testID={`piece-${piece}`}
              accessibilityLabel={UNITS[kinds[piece]].word}
              style={[styles.piece, placeOf(toScreen(shown[piece]!), unit)]}
            >
              <Below {...look} ring={isOwn ? 'own' : piece === lastPiece ? 'last' : null} />
              <Piece {...look} isFacingLeft={isLeft} />
            </View>
          );
        })}
        {/* Above the figures, which would hide an arrow that points away from us */}
        {aim('arrow')}
        {film && <Rings showing={film} unit={unit} toScreen={toScreen} />}
        {sand.isFenced && <Fence {...{ middle, unit }} radius={sand.radius} isNear />}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  whole: { overflow: 'hidden', borderRadius: 14 },
  piece: { position: 'absolute' },
  round: {
    position: 'absolute',
    top: 8,
    left: 0,
    right: 0,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.text,
  },
});
