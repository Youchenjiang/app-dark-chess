/**
 * TableScreen - Who plays: the person at the near side of a table, the others across from them
 */

import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { isUnfinished, useGameStore } from '../store/gameStore';
import { canTeamUp, isComputer } from '../store/seats';
import { Button } from '../components/Button';
import { ICON_BUTTON_SIZE, IconButton } from '../components/IconButton';
import { MoreDialog } from '../components/MoreDialog';
import { RestartDialog } from '../components/RestartDialog';
import { SeatDialog } from '../components/SeatDialog';
import { SEAT_WIDTH, SeatView } from '../components/SeatView';
import { COLORS, MAX_FONT_SCALE, SHORT_SCREEN } from '../ui/theme';

const PLACES = ['左邊：', '右邊：'];

interface TableScreenProps {
  onHome: () => void;
  onPlay: () => void;
  /** Wait for somebody on another phone first */
  onWait: () => void;
}

export const TableScreen: React.FC<TableScreenProps> = ({ onHome, onPlay, onWait }) => {
  const { others, setOther, teamsUp, cheats, match, newMatch } = useGameStore();
  const isShort = useWindowDimensions().height < SHORT_SCREEN;
  /** Seat being changed */
  const [openSeat, setOpenSeat] = useState<number | null>(null);
  const [showMore, setShowMore] = useState(false);
  const [askRestart, setAskRestart] = useState(false);
  // What is on takes the place of the word, so nobody plays with it unknowingly
  const extras = [teamsUp && canTeamUp(others) && '聯手', cheats && '作弊'].filter(Boolean);

  const start = () => {
    newMatch();
    onPlay();
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <IconButton icon="previous" label="選單" onPress={onHome} />
        {others.some(isComputer) && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={['更多', ...extras].join('，')}
            onPress={() => setShowMore(true)}
            style={({ pressed }) => [styles.more, pressed && styles.pressed]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={styles.moreText}>
              {extras.join('・') || '更多'}
            </Text>
          </Pressable>
        )}
      </View>
      <ScrollView contentContainerStyle={[styles.content, isShort && styles.shortContent]}>
        <Text
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          accessibilityRole="header"
          style={[styles.title, isShort && styles.shortTitle]}
        >
          暗棋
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
        <Button
          kind="primary"
          label="開始"
          onPress={
            // A game with another phone leaves the unfinished one alone
            others.includes('guest')
              ? onWait
              : isUnfinished({ match })
                ? () => setAskRestart(true)
                : start
          }
          style={styles.start}
        />
      </ScrollView>

      {openSeat !== null && (
        <SeatDialog
          seat={others[openSeat]}
          canBeEmpty={others[1 - openSeat] !== 'empty'}
          onChoose={seat => {
            setOther(openSeat, seat);
            setOpenSeat(null);
          }}
          onClose={() => setOpenSeat(null)}
        />
      )}
      {showMore && <MoreDialog onClose={() => setShowMore(false)} />}
      {askRestart && <RestartDialog onConfirm={start} onCancel={() => setAskRestart(false)} />}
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
  more: {
    minHeight: ICON_BUTTON_SIZE,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  moreText: { fontSize: 16, color: COLORS.accent },
  pressed: { backgroundColor: COLORS.pressed },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 24,
    paddingBottom: 48,
    gap: 12,
  },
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
  start: { alignSelf: 'stretch', marginHorizontal: 28 },
});
