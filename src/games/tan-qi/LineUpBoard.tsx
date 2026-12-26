/**
 * LineUpBoard - Choose which five pieces to bring, and on which circles they stand. The others are
 * shown once they are ready too.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GestureResponderEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '../../components/Button';
import { COLORS, MAX_FONT_SCALE } from '../../ui/theme';
import type { BoardProps } from '../types';
import { Arena } from './Arena';
import { ARENA, Action, State, isLiningUp, playerCountOf } from './engine';
import { Ground, circle } from './Ground';
import { NO_SCROLLING, TALLEST, layoutOfOwnPart } from './layout';
import { Below, Piece, boxOf, placeOf } from './Piece';
import type { Spot } from './physics';
import { CIRCLES, TEAMS, Team, countKind, turnToSeat } from './places';
import { sidesOf } from './sides';
import { MOST_OF_A_KIND, SIZE, UNITS } from './units';

/** A finger this near to a circle means that one, in dp */
const NEAR = 40;
/** Moved less than this, it was a tap */
const TAP = 8;
const BUTTONS = 50;
const GAP = 8;
const MOST_TRAY = 104;

/** What this person last brought, until the app is closed */
let chosen: Team = TEAMS[0];

interface Held {
  /** Place in the team */
  member: number;
  /** Where the finger came down on the page, and how far it went since */
  finger: Spot;
  by: Spot;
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
  const shownPlayer = player ?? viewer ?? 0;
  const color = sidesOf(playerCount)[shownPlayer];
  const tray = Math.min(MOST_TRAY, height * 0.24);
  const sandHeight = player === null ? height : height - tray - BUTTONS - GAP * 2;
  const layout = useMemo(() => layoutOfOwnPart(width, sandHeight), [width, sandHeight]);
  const { unit, middle, toScreen } = layout;

  const [team, setTeam] = useState<Team>(chosen);
  const [offer, setOffer] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [held, setHeld] = useState<Held | null>(null);
  const holding = useRef<Held | null>(null);
  const hold = (next: Held | null) => {
    holding.current = next;
    setHeld(next);
  };

  const kindNow = picked === null ? null : team[picked][1];
  const hint =
    player === null
      ? '等別人排好'
      : (note ??
        (kindNow === null
          ? '點棋子，換兵種或換位置'
          : `${UNITS[kindNow].word}：${UNITS[kindNow].skill}`));
  useEffect(() => onHint(hint), [hint, onHint]);

  const bring = (next: Team) => {
    setTeam(next);
    setPicked(null);
    setNote(null);
  };
  // The hint button offers one of the ready-made ones
  useEffect(() => {
    if (suggestion && isLiningUp(suggestion)) bring(suggestion.team);
  }, [suggestion]);

  /** To another circle; whoever stands there comes here */
  const moveTo = (member: number, to: number) => {
    const from = team[member][0];
    setTeam(
      team.map(([at, kind], i) => [i === member ? to : at === to ? from : at, kind] as Team[number])
    );
    setNote(null);
  };
  const circleAt = ([x, y]: Spot, isFigure: boolean): number | null => {
    const distances = CIRCLES.map((spot, i) => {
      const [cx, cy] = toScreen(spot);
      const isTaken = team.some(([at]) => at === i);
      // People touch the figure rather than its base
      const up = isFigure && isTaken ? TALLEST * 0.3 * unit : 0;
      return Math.sqrt((cx - x) ** 2 + (cy - up - y) ** 2);
    });
    const nearest = distances.indexOf(Math.min(...distances));
    return distances[nearest] <= NEAR ? nearest : null;
  };

  const start = ({
    nativeEvent: { locationX, locationY, pageX, pageY },
  }: GestureResponderEvent) => {
    const at = circleAt([locationX, locationY], true);
    const member = team.findIndex(([place]) => place === at);
    if (member >= 0) hold({ member, finger: [pageX, pageY], by: [0, 0] });
    else if (at !== null && picked !== null) {
      moveTo(picked, at);
      setPicked(null);
    }
  };
  const move = ({ nativeEvent: { pageX, pageY } }: GestureResponderEvent) => {
    const now = holding.current;
    if (now) hold({ ...now, by: [pageX - now.finger[0], pageY - now.finger[1]] });
  };
  const letGo = () => {
    const now = holding.current;
    hold(null);
    if (!now) return;
    const { member, by } = now;
    if (Math.abs(by[0]) + Math.abs(by[1]) < TAP) {
      setPicked(picked === member ? null : member);
      setNote(null);
      return;
    }
    const [x, y] = toScreen(CIRCLES[team[member][0]]);
    const to = circleAt([x + by[0], y + by[1]], false);
    if (to !== null) moveTo(member, to);
    setPicked(null);
  };

  const swapFor = (kind: number) => {
    if (picked === null) setNote('先點沙場上的棋子');
    else if (kind === kindNow) setPicked(null);
    else if (countKind(team, kind) >= MOST_OF_A_KIND)
      setNote(`${UNITS[kind].word}最多帶 ${MOST_OF_A_KIND} 顆`);
    else {
      setTeam(team.map(([at, old], i) => [at, i === picked ? kind : old] as Team[number]));
      setNote(null);
    }
  };
  const goOn = () => {
    chosen = team;
    onAction({ team });
  };
  const offerNext = () => {
    const next = (offer + 1) % TEAMS.length;
    setOffer(next);
    bring(TEAMS[next]);
  };

  // Once ready, they stand where the game has them
  const from = shownPlayer * SIZE;
  const shown: { spot: Spot; kind: number }[] =
    player === null
      ? turnToSeat(
          state.spots.slice(from, from + SIZE) as Spot[],
          (playerCount - shownPlayer) % playerCount,
          playerCount
        ).map((spot, i) => ({ spot, kind: state.kinds[from + i] }))
      : team.map(([at, kind]) => ({ spot: CIRCLES[at], kind }));
  const order = shown
    .map((one, member) => ({ ...one, member }))
    .sort((a, b) => a.spot[1] - b.spot[1])
    .sort((a, b) => Number(a.member === held?.member) - Number(b.member === held?.member));

  const trayWidth = Math.min(width, 440);
  const trayUnit = Math.min((tray - 34) / 345, (trayWidth / SIZE - 8) / 300);
  return (
    <View style={{ width, height }}>
      <View
        testID="line-up"
        style={[{ width, height: sandHeight }, styles.sand, NO_SCROLLING]}
        onStartShouldSetResponder={() => player !== null}
        onResponderTerminationRequest={() => false}
        onResponderGrant={start}
        onResponderMove={move}
        onResponderRelease={letGo}
        onResponderTerminate={() => hold(null)}
      >
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Arena
            {...{ width, middle, unit }}
            height={sandHeight}
            radius={ARENA}
            nextRadius={null}
          />
          {CIRCLES.map((spot, i) => (
            <Ground key={i} at={toScreen(spot)} reach={92 * unit}>
              <View
                testID={`circle-${i}`}
                style={[
                  circle(92 * unit, 92 * unit),
                  styles.circle,
                  picked !== null && styles.free,
                ]}
              />
            </Ground>
          ))}
          {order.map(({ spot, kind, member }) => {
            const [x, y] = toScreen(spot);
            const [dx, dy] = held?.member === member ? held.by : [0, 0];
            const look = { kind, color, unit };
            return (
              <View
                key={member}
                testID={`member-${member}`}
                accessibilityLabel={UNITS[kind].word}
                style={[styles.piece, placeOf([x + dx, y + dy], unit)]}
              >
                <Below {...look} ring={picked === member ? 'own' : null} />
                <Piece {...look} />
              </View>
            );
          })}
        </View>
      </View>
      {player !== null && (
        <>
          <View style={[styles.tray, { width: trayWidth, height: tray }]}>
            {UNITS.map(({ word, skill }, kind) => {
              const count = countKind(team, kind);
              const { width: boxWidth, height: boxHeight } = boxOf(trayUnit);
              return (
                <Pressable
                  key={kind}
                  testID={`kind-${kind}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${word}，${skill}，帶了 ${count} 顆`}
                  onPress={() => swapFor(kind)}
                  style={({ pressed }) => [
                    styles.kind,
                    kindNow === kind && styles.kindNow,
                    pressed && styles.pressed,
                  ]}
                >
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      left: '50%',
                      top: tray - 32 - 50 * trayUnit - boxHeight / 2,
                      marginLeft: -boxWidth / 2,
                    }}
                  >
                    <Piece kind={kind} color={color} unit={trayUnit} />
                  </View>
                  <View style={styles.label}>
                    <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={styles.word}>
                      {word}
                    </Text>
                    {Array.from({ length: MOST_OF_A_KIND }, (_, i) => (
                      <View key={i} style={[styles.dot, i < count && styles.used]} />
                    ))}
                  </View>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.buttons}>
            <Button label="換一組" onPress={offerNext} style={styles.button} />
            <Button label="開戰" kind="primary" onPress={goOn} style={styles.button} />
          </View>
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  sand: { overflow: 'hidden', borderRadius: 14 },
  piece: { position: 'absolute' },
  circle: {
    borderWidth: 2,
    borderColor: 'rgba(255, 250, 235, 0.85)',
    backgroundColor: 'rgba(122, 74, 33, 0.14)',
  },
  free: { borderColor: '#FFC21F' },
  tray: { flexDirection: 'row', gap: 5, marginTop: GAP, alignSelf: 'center' },
  kind: {
    flex: 1,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    borderRadius: 10,
    borderWidth: 2,
    borderColor: COLORS.line,
    backgroundColor: COLORS.surface,
  },
  kindNow: { borderColor: '#FFC21F', backgroundColor: '#FFF0C9' },
  pressed: { opacity: 0.7 },
  label: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    height: 26,
  },
  word: { marginRight: 2, fontSize: 17, fontWeight: 'bold', color: COLORS.text },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: COLORS.accent,
  },
  used: { backgroundColor: COLORS.accent },
  buttons: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    height: BUTTONS,
    marginTop: GAP,
  },
  button: { width: 130, paddingHorizontal: 6 },
});
