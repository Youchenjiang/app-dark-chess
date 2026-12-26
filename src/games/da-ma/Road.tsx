/**
 * Road - The part of the board that never changes: squares, stations, walls and the way to go
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS } from '../../ui/theme';
import { HOME_AREA, WALLS, centerOf } from './layout';
import { HOME, LAST_PLACE, PASS, ROWS, STATIONS } from './path';

const PLACES = Array.from({ length: LAST_PLACE }, (_, i) => i + 1);
const GAP = 1;

export const Road = React.memo(function Road({ unit }: { unit: number }) {
  const thickness = Math.max(3, unit * 0.09);
  return (
    <>
      {PLACES.map(place => {
        const { x, y } = centerOf(place);
        const isStation = STATIONS.includes(place);
        return (
          <View
            key={place}
            style={[
              styles.square,
              isStation && styles.station,
              {
                left: (x - 0.5) * unit + GAP,
                top: (y - 0.5) * unit + GAP,
                width: unit - GAP * 2,
                height: unit - GAP * 2,
                borderRadius: unit * 0.1,
              },
            ]}
          >
            {isStation ? (
              <Text
                allowFontScaling={false}
                style={[styles.name, { fontSize: unit * 0.52, lineHeight: unit * 0.7 }]}
              >
                {place === PASS ? '關' : '驛'}
              </Text>
            ) : (
              <Arrow from={place} size={unit * 0.15} />
            )}
          </View>
        );
      })}

      <View
        style={[
          styles.home,
          {
            left: HOME_AREA.left * unit,
            top: HOME_AREA.top * unit,
            width: HOME_AREA.width * unit,
            height: HOME_AREA.height * unit,
          },
        ]}
      >
        <Text
          allowFontScaling={false}
          style={[styles.title, { fontSize: unit * 0.44, lineHeight: unit * 0.6 }]}
        >
          終點
        </Text>
      </View>

      <Text
        allowFontScaling={false}
        style={[
          styles.start,
          {
            top: (ROWS + 0.06) * unit,
            width: unit,
            fontSize: unit * 0.26,
            lineHeight: unit * 0.36,
          },
        ]}
      >
        起點
      </Text>

      {WALLS.map(({ left, top, isUpright }) => (
        <View
          key={`${left}-${top}-${isUpright}`}
          style={[
            styles.wall,
            {
              left: left * unit - thickness / 2,
              top: top * unit - thickness / 2,
              width: (isUpright ? 0 : unit) + thickness,
              height: (isUpright ? unit : 0) + thickness,
              borderRadius: thickness / 2,
            },
          ]}
        />
      ))}
    </>
  );
});

/** Points to the next place */
const Arrow: React.FC<{ from: number; size: number }> = ({ from, size }) => {
  const here = centerOf(from);
  const next = centerOf(Math.min(from + 1, HOME));
  const angle = Math.atan2(next.y - here.y, next.x - here.x);
  return (
    <View
      style={[
        styles.arrow,
        { width: size, height: size, transform: [{ rotate: `${angle + Math.PI / 4}rad` }] },
      ]}
    />
  );
};

const styles = StyleSheet.create({
  square: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 240, 210, 0.32)',
  },
  station: { backgroundColor: 'rgba(122, 74, 33, 0.62)' },
  name: {
    fontWeight: 'bold',
    textAlign: 'center',
    color: '#F5DFB6',
    includeFontPadding: false,
  },
  arrow: {
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderColor: COLORS.boardLine,
    opacity: 0.45,
  },
  home: { position: 'absolute', alignItems: 'center', backgroundColor: 'rgba(255, 250, 241, 0.5)' },
  title: {
    marginTop: 4,
    fontWeight: 'bold',
    textAlign: 'center',
    color: COLORS.boardFrame,
    includeFontPadding: false,
  },
  start: {
    position: 'absolute',
    left: 0,
    fontWeight: 'bold',
    textAlign: 'center',
    color: COLORS.boardFrame,
    includeFontPadding: false,
  },
  wall: { position: 'absolute', backgroundColor: COLORS.boardFrame },
});
