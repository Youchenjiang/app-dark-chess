/**
 * TurnBanner - Says whose turn it is, what they can do, and how long until captures are counted
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Match } from '../core/types';
import { describeLastAction, factionName, getPlayerFaction } from '../ui/labels';
import { COLORS, FACTION_INK, MAX_FONT_SCALE } from '../ui/theme';

const DRAW_WARNING = 15;

interface TurnBannerProps {
  match: Match;
  playerNames: string[];
  hint?: string;
}

export const TurnBanner: React.FC<TurnBannerProps> = ({ match, playerNames, hint }) => {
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

  return (
    <View style={styles.banner}>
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
        style={styles.turn}
      >
        <Text
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          testID="turn-text"
          numberOfLines={1}
          style={[styles.title, faction && !isEnded && { color: FACTION_INK[faction.color] }]}
        >
          {title}
        </Text>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={2} style={styles.hint}>
          {hint ?? defaultHint}
        </Text>
      </View>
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
  );
};

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  turn: { flex: 1 },
  title: { fontSize: 19, fontWeight: 'bold', color: COLORS.text },
  hint: { fontSize: 14, color: COLORS.textMuted, marginTop: 2 },
  draw: {
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: '#EADBC0',
  },
  drawNear: { backgroundColor: COLORS.warning },
  drawNumber: { fontSize: 17, fontWeight: 'bold', color: COLORS.text },
  drawLabel: { fontSize: 11, color: COLORS.text },
  drawNearText: { color: '#FFFFFF' },
});
