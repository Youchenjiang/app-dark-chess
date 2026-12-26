/**
 * LineUpBoard - Put the own pieces where they should stand. The others are shown once they are
 * ready too.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GestureResponderEvent, StyleSheet, View } from 'react-native';
import { Button } from '../../components/Button';
import { COLORS } from '../../ui/theme';
import type { BoardProps } from '../types';
import { Arena } from './Arena';
import { ARENA, Action, State, isLiningUp, playerCountOf } from './engine';
import { NO_SCROLLING, layoutFor } from './layout';
import { Piece } from './Piece';
import type { Spot } from './physics';
import { LINE_UPS, isInside, isTouching, turnToSeat } from './places';
import { sidesOf } from './sides';
import { SIZE, UNITS } from './units';

/** A finger this near to a piece means that piece, in dp */
const NEAR = 34;
const BUTTON_WIDTH = 104;

/** How this person last put them, by the number of players; until the app is closed */
const chosen: Record<number, Spot[]> = {};

interface Held {
  kind: number;
  /** Where the finger came down, on the page */
  finger: Spot;
  at: Spot;
}

export const LineUpBoard: React.FC<BoardProps<State, Action>> = ({
  state,
  player,
  viewer,
  suggestion,
  width,
  height,
  onAction,
  onHint,
}) => {
  const playerCount = playerCountOf(state);
  // The part at the bottom belongs to whoever is putting pieces in place
  const { unit, middle, toScreen } = useMemo(
    () => layoutFor(width, height, playerCount, 0),
    [width, height, playerCount]
  );
  const shownPlayer = player ?? viewer ?? 0;
  const color = sidesOf(playerCount)[shownPlayer];

  const [places, setPlaces] = useState<Spot[]>(
    () => chosen[playerCount] ?? LINE_UPS[0].map(([x, y]): Spot => [x, y])
  );
  const [offer, setOffer] = useState(0);
  const [held, setHeld] = useState<Held | null>(null);
  const holding = useRef<Held | null>(null);
  const hold = (next: Held | null) => {
    holding.current = next;
    setHeld(next);
  };

  const canStand = (kind: number, spot: Spot) =>
    isInside(kind, spot, playerCount, ARENA) &&
    places.every((place, other) => other === kind || !isTouching(kind, spot, other, place));
  const isWrong = held !== null && !canStand(held.kind, held.at);

  const hint =
    player === null ? '等別人排好' : isWrong ? '這裡放不下' : held ? null : '拖動棋子，排好就開戰';
  useEffect(() => onHint(hint), [hint, onHint]);

  // The hint button offers one of the ready-made ones
  useEffect(() => {
    if (suggestion && isLiningUp(suggestion)) setPlaces(suggestion.places);
  }, [suggestion]);

  const start = ({
    nativeEvent: { locationX, locationY, pageX, pageY },
  }: GestureResponderEvent) => {
    const distances = places.map(place => {
      const [x, y] = toScreen(place);
      return Math.sqrt((x - locationX) ** 2 + (y - locationY) ** 2);
    });
    const kind = distances.indexOf(Math.min(...distances));
    if (distances[kind] <= NEAR) hold({ kind, finger: [pageX, pageY], at: places[kind] });
  };
  const move = ({ nativeEvent: { pageX, pageY } }: GestureResponderEvent) => {
    const now = holding.current;
    if (!now) return;
    const [x, y] = places[now.kind];
    const along = (from: number, by: number) => Math.round(from + by / unit) + 0;
    hold({ ...now, at: [along(x, pageX - now.finger[0]), along(y, pageY - now.finger[1])] });
  };
  const letGo = () => {
    const now = holding.current;
    hold(null);
    // Back to where it was if there is no room
    if (!now || !canStand(now.kind, now.at)) return;
    setPlaces(places.map((place, kind) => (kind === now.kind ? now.at : place)));
  };

  const goOn = () => {
    chosen[playerCount] = places;
    onAction({ places });
  };
  const offerNext = () => {
    const next = (offer + 1) % LINE_UPS.length;
    setOffer(next);
    setPlaces(LINE_UPS[next].map(([x, y]): Spot => [x, y]));
  };

  // Once ready, they stand where the game has them
  const back = turnToSeat(
    state.spots.slice(shownPlayer * SIZE, (shownPlayer + 1) * SIZE) as Spot[],
    (playerCount - shownPlayer) % playerCount,
    playerCount
  );
  const shown = player === null ? back : places;

  return (
    <View style={{ width, height }}>
      <View
        testID="line-up"
        style={[StyleSheet.absoluteFill, NO_SCROLLING]}
        onStartShouldSetResponder={() => player !== null}
        onResponderTerminationRequest={() => false}
        onResponderGrant={start}
        onResponderMove={move}
        onResponderRelease={letGo}
        onResponderTerminate={() => hold(null)}
      >
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Arena middle={middle} unit={unit} radius={ARENA} isFenced nextRadius={null} />
          <Borders middle={middle} length={ARENA * unit} playerCount={playerCount} />
          {shown.map((place, kind) => {
            const isHeld = held?.kind === kind;
            const { word, radius } = UNITS[kind];
            const [x, y] = toScreen(isHeld ? held.at : place);
            const size = radius * 2 * unit;
            return (
              <View
                key={kind}
                testID={`place-${kind}`}
                accessibilityLabel={word}
                style={[
                  styles.piece,
                  { left: x - size / 2, top: y - size / 2, width: size, height: size },
                  isHeld && styles.held,
                ]}
              >
                {player !== null && (
                  <View
                    style={[
                      styles.ring,
                      { width: size + 8, height: size + 8, borderRadius: size / 2 + 4 },
                      isHeld && isWrong && styles.wrong,
                    ]}
                  />
                )}
                <Piece word={word} color={color} size={size} />
              </View>
            );
          })}
        </View>
      </View>
      {player !== null && (
        <View
          pointerEvents="box-none"
          style={[styles.buttons, { top: middle[1] - ARENA * unit * 0.36 - 25, width }]}
        >
          <Button label="換排法" onPress={offerNext} style={styles.button} />
          <Button label="開戰" kind="primary" onPress={goOn} style={styles.button} />
        </View>
      )}
    </View>
  );
};

/** The two lines beside the own part; one straight across for two players */
const Borders: React.FC<{ middle: Spot; length: number; playerCount: number }> = ({
  middle: [x, y],
  length,
  playerCount,
}) => (
  <>
    {[-1, 1].map(side => {
      const half = Math.PI / playerCount;
      const [wx, wy] = [side * Math.sin(half), Math.cos(half)];
      return (
        <View
          key={side}
          style={[
            styles.border,
            {
              left: x + (wx * length) / 2 - length / 2,
              top: y + (wy * length) / 2 - 1.5,
              width: length,
              transform: [{ rotate: `${Math.atan2(wy, wx)}rad` }],
            },
          ]}
        />
      );
    })}
  </>
);

const styles = StyleSheet.create({
  piece: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  held: { zIndex: 1, opacity: 0.9 },
  ring: { position: 'absolute', borderWidth: 2.5, borderColor: COLORS.select },
  wrong: { borderColor: COLORS.capture },
  border: { position: 'absolute', height: 3, backgroundColor: 'rgba(140, 90, 43, 0.55)' },
  buttons: {
    position: 'absolute',
    left: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
  },
  button: { width: BUTTON_WIDTH, paddingHorizontal: 6 },
});
