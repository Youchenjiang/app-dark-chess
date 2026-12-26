/**
 * TurnBanner - Says whose turn it is, what they can do, and how long until captures are counted
 */

import React from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Match } from '../core/types';
import { describeLastAction, factionName, getPlayerFaction } from '../ui/labels';
import { COLORS, FACTION_INK, MAX_FONT_SCALE, ONE_LINE } from '../ui/theme';

const DRAW_WARNING = 15;
/** Height of the hint line at normal text size */
const HINT_LINE = 22;
/** Height of the title and the count, kept when the count is not there */
const TOP_LINE = 40;

interface TurnBannerProps {
  match: Match;
  playerNames: string[];
  hint?: string;
}

export const TurnBanner: React.FC<TurnBannerProps> = ({ match, playerNames, hint }) => {
  const { fontScale } = useWindowDimensions();
  const faction = getPlayerFaction(match, match.currentPlayerIndex);
  const name = playerNames[match.currentPlayerIndex];
  const drawIn = match.movesWithoutCapture;
  const isEnded = match.status === 'ended';
  const defaultHint = isEnded
    ? '按「再玩」開始新的一局'
    : faction
      ? match.board.some(p => p?.isRevealed && p.factionId === faction.id)
        ? '點自己的棋子，或翻一顆棋'
        : '翻一顆棋'
      : '翻一顆棋，決定你是哪一方';
  const title = isEnded
    ? '這局結束了'
    : faction
      ? `輪到${name}（${factionName(faction.color)}）`
      : `輪到${name}`;
  const isDrawNear = drawIn !== null && drawIn <= DRAW_WARNING;

  const scale = Math.min(fontScale, MAX_FONT_SCALE);

  return (
    <View
      // Read out as it changes: what was just played, then whose turn it is
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={[
        match.lastAction && describeLastAction(match, playerNames),
        title,
        hint ?? defaultHint,
      ]
        .filter(Boolean)
        .join('。')}
    >
      <View style={[styles.top, { minHeight: Math.round(TOP_LINE * scale) }]}>
        <Text
          {...ONE_LINE}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          testID="turn-text"
          style={[styles.title, faction && !isEnded && { color: FACTION_INK[faction.color] }]}
        >
          {title}
        </Text>
        {drawIn !== null && !isEnded && (
          <View style={[styles.draw, isDrawNear && styles.drawNear]}>
            <Text
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              style={[styles.drawNumber, isDrawNear && styles.drawNearText]}
            >
              {`${drawIn} 步`}
            </Text>
            <Text
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              style={[styles.drawLabel, isDrawNear && styles.drawNearText]}
            >
              沒吃子就結算
            </Text>
          </View>
        )}
      </View>
      <View
        // Always the same height, so the board stays put whatever is written here
        style={[styles.hintLine, { height: Math.round(HINT_LINE * scale) }]}
      >
        <Text
          {...ONE_LINE}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          testID="hint-text"
          style={styles.hint}
        >
          {hint ?? defaultHint}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, fontSize: 19, fontWeight: 'bold', color: COLORS.text },
  hintLine: { justifyContent: 'center' },
  hint: { fontSize: 14, color: COLORS.textMuted },
  draw: {
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: '#EADBC0',
  },
  drawNear: { backgroundColor: COLORS.warning },
  drawNumber: { fontSize: 15, fontWeight: 'bold', color: COLORS.text },
  drawLabel: { fontSize: 11, color: COLORS.text },
  drawNearText: { color: '#FFFFFF' },
});
