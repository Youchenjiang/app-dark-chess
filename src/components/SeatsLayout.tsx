/**
 * SeatsLayout - The table of a game: the person at the near side, the others across from them
 */

import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Seat } from '../store/seats';
import { COLORS, MAX_FONT_SCALE, SHORT_SCREEN, WIDE_SCREEN } from '../ui/theme';
import { ICON_BUTTON_SIZE, IconButton } from './IconButton';
import { SeatDialog } from './SeatDialog';
import { SEAT_WIDTH, SeatView } from './SeatView';

const PLACES = ['左邊：', '右邊：'];

interface SeatsLayoutProps {
  title: string;
  /** The seats to the left and right of the person */
  others: Seat[];
  /** Whether two can play it */
  canBeEmpty: boolean;
  /** Whether it can be played between phones */
  canBeApart?: boolean;
  onChange: (index: number, seat: Seat) => void;
  onHome: () => void;
  /** A word in the corner, for what few people need */
  corner?: { text: string; spoken: string; onPress: () => void };
  /** Buttons at the bottom */
  children: React.ReactNode;
}

export const SeatsLayout: React.FC<SeatsLayoutProps> = ({
  title,
  others,
  canBeEmpty,
  canBeApart = false,
  onChange,
  onHome,
  corner,
  children,
}) => {
  const { width, height } = useWindowDimensions();
  const isShort = height < SHORT_SCREEN;
  const isWide = width >= WIDE_SCREEN && !isShort;
  /** Seat being changed */
  const [openSeat, setOpenSeat] = useState<number | null>(null);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <IconButton icon="previous" label="選單" onPress={onHome} />
        {corner && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={corner.spoken}
            onPress={corner.onPress}
            style={({ pressed }) => [styles.corner, pressed && styles.pressed]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={styles.cornerText}>
              {corner.text}
            </Text>
          </Pressable>
        )}
      </View>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          isShort && styles.shortContent,
          isWide && styles.wideContent,
        ]}
      >
        <Text
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          accessibilityRole="header"
          style={[styles.title, isShort && styles.shortTitle]}
        >
          {title}
        </Text>
        <View style={styles.around}>
          <View style={styles.table} />
          {others.map((seat, index) => (
            <View
              key={index}
              testID={`seat-${index}`}
              style={index === 0 ? styles.left : styles.right}
            >
              <SeatView seat={seat} place={PLACES[index]} onPress={() => setOpenSeat(index)} />
            </View>
          ))}
          <View style={styles.near}>
            <SeatView seat="you" />
          </View>
        </View>
        <View style={styles.buttons}>{children}</View>
      </ScrollView>

      {openSeat !== null && (
        <SeatDialog
          seat={others[openSeat]}
          canBeEmpty={canBeEmpty && others[1 - openSeat] !== 'empty'}
          canBeApart={canBeApart}
          onChoose={seat => {
            onChange(openSeat, seat);
            setOpenSeat(null);
          }}
          onClose={() => setOpenSeat(null)}
        />
      )}
    </View>
  );
};

/** The table with its seats; fits a 320 dp wide phone */
const WIDTH = 304;
const TABLE = 140;

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingTop: 6,
  },
  corner: {
    minHeight: ICON_BUTTON_SIZE,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  cornerText: { fontSize: 16, color: COLORS.accent },
  pressed: { backgroundColor: COLORS.pressed },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 24,
    paddingBottom: 48,
    gap: 12,
  },
  /** The buttons stay near the seats, where the mouse is */
  wideContent: { justifyContent: 'center', gap: 44 },
  shortContent: { paddingTop: 0, paddingBottom: 20 },
  title: { fontSize: 38, fontWeight: 'bold', color: COLORS.text },
  shortTitle: { fontSize: 30 },
  around: { width: WIDTH, height: 312 },
  table: {
    position: 'absolute',
    left: (WIDTH - TABLE) / 2,
    top: 48,
    width: TABLE,
    height: TABLE,
    borderRadius: TABLE / 2,
    borderWidth: 5,
    borderColor: COLORS.boardLine,
    backgroundColor: COLORS.board,
    opacity: 0.5,
  },
  left: { position: 'absolute', left: 0, top: 0 },
  right: { position: 'absolute', right: 0, top: 0 },
  near: { position: 'absolute', left: (WIDTH - SEAT_WIDTH) / 2, top: 200 },
  buttons: { alignSelf: 'stretch', marginHorizontal: 28, gap: 10 },
});
