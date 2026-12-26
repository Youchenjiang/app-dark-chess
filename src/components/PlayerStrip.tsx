/**
 * PlayerStrip - Each player's side, pieces captured and left. Only whoever plays now is filled in.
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
          style={[styles.card, isTurn && { backgroundColor: ink }, isOut && styles.out]}
        >
          <View style={styles.who}>
            <Text
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              {...ONE_LINE}
              style={[styles.side, { color: ink }, isTurn && styles.onInk]}
            >
              {faction ? factionName(faction.color) : '未定'}
            </Text>
            <Text
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              {...ONE_LINE}
              style={[styles.name, isTurn && styles.onInk]}
            >
              {name}
            </Text>
          </View>
          <Text
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            {...ONE_LINE}
            style={[styles.detail, isTurn && styles.onInk]}
          >
            {!faction
              ? ' '
              : isOut
                ? '出局'
                : `吃 ${match.capturedByFaction[faction.id].length}・剩 ${countPieces(match, faction.id)}`}
          </Text>
        </View>
      );
    })}
  </View>
);

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', gap: 6 },
  card: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 4,
    paddingVertical: 4,
    borderRadius: 10,
  },
  out: { opacity: 0.4 },
  who: { flexDirection: 'row', alignItems: 'baseline', gap: 3 },
  side: { fontSize: 17, fontWeight: 'bold' },
  name: { flexShrink: 1, fontSize: 12.5, color: COLORS.text },
  detail: { fontSize: 12.5, color: COLORS.textMuted },
  onInk: { color: '#FFFFFF' },
});
