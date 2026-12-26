/**
 * PlayerStrip - One card per player: side, pieces captured and left, and whose turn it is
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Match } from '../core/types';
import { countPieces, factionName, getPlayerFaction } from '../ui/labels';
import { COLORS, FACTION_INK, MAX_FONT_SCALE, ONE_LINE } from '../ui/theme';

interface PlayerStripProps {
  match: Match;
  playerNames: string[];
}

export const PlayerStrip: React.FC<PlayerStripProps> = ({ match, playerNames }) => (
  <View style={styles.strip}>
    {playerNames.map((name, playerIndex) => {
      const faction = getPlayerFaction(match, playerIndex);
      const isOut = !!faction && !match.activeFactions.includes(faction.id);
      const isTurn = match.status !== 'ended' && match.currentPlayerIndex === playerIndex;
      const ink = faction ? FACTION_INK[faction.color] : COLORS.textMuted;

      return (
        <View
          key={playerIndex}
          testID={`player-${playerIndex}`}
          accessible
          accessibilityState={{ selected: isTurn }}
          style={[
            styles.card,
            isTurn && { borderColor: ink, backgroundColor: '#FFFFFF' },
            isOut && styles.out,
          ]}
        >
          <View style={[styles.turnBar, isTurn && { backgroundColor: ink }]} />
          <View style={styles.who}>
            <Text
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              {...ONE_LINE}
              style={[styles.side, { color: ink }]}
            >
              {faction ? factionName(faction.color) : '未定'}
            </Text>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} {...ONE_LINE} style={styles.name}>
              {name}
            </Text>
          </View>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} {...ONE_LINE} style={styles.detail}>
            {!faction
              ? '還沒翻到'
              : `吃 ${match.capturedByFaction[faction.id].length}・${
                  isOut ? '出局' : `剩 ${countPieces(match, faction.id)}`
                }`}
          </Text>
        </View>
      );
    })}
  </View>
);

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', gap: 8 },
  card: {
    flex: 1,
    alignItems: 'center',
    paddingBottom: 5,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: COLORS.line,
    backgroundColor: COLORS.surface,
    overflow: 'hidden',
  },
  out: { opacity: 0.45 },
  turnBar: { height: 5, alignSelf: 'stretch', marginBottom: 3 },
  side: { fontSize: 17, fontWeight: 'bold' },
  who: { flexDirection: 'row', alignItems: 'baseline', gap: 3 },
  name: { flexShrink: 1, fontSize: 12.5, color: COLORS.text },
  detail: { fontSize: 13, color: COLORS.text },
});
