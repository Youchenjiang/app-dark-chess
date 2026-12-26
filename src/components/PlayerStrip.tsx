/**
 * PlayerStrip - Each player's side and pieces left. Only whoever plays now is filled in, and a
 * tap shows what it took and lost.
 */

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { getCaptureLeader } from '../core/GameEngine';
import { Match } from '../core/types';
import { countPieces, factionName, getPlayerFaction, isCountNear } from '../ui/labels';
import { Icon } from './IconButton';
import { COLORS, FACTION_INK, MAX_FONT_SCALE, ONE_LINE } from '../ui/theme';

interface PlayerStripProps {
  match: Match;
  playerNames: string[];
  /** A side's card was pressed */
  onShow: (factionId: string) => void;
}

export const PlayerStrip: React.FC<PlayerStripProps> = ({ match, playerNames, onShow }) => {
  // Captures only matter once they are about to be counted
  const leaderId = match.status !== 'ended' && isCountNear(match) ? getCaptureLeader(match) : null;

  return (
    <View style={styles.strip}>
      {playerNames.map((name, playerIndex) => {
        const faction = getPlayerFaction(match, playerIndex);
        const isOut = !!faction && !match.activeFactions.includes(faction.id);
        const isTurn = match.status !== 'ended' && match.currentPlayerIndex === playerIndex;
        const isLeader = !!faction && faction.id === leaderId;
        const ink = faction ? FACTION_INK[faction.color] : COLORS.textMuted;
        const left = faction ? countPieces(match, faction.id) : 0;
        const state = !faction ? null : isOut ? '出局' : `剩 ${left} 顆${isLeader ? '，領先' : ''}`;

        return (
          <Pressable
            key={playerIndex}
            testID={`player-${playerIndex}`}
            accessibilityRole={faction ? 'button' : undefined}
            accessibilityLabel={[faction ? factionName(faction.color) : '未定', name, state]
              .filter(Boolean)
              .join('，')}
            accessibilityHint="看吃了哪些棋"
            accessibilityState={{ selected: isTurn }}
            disabled={!faction}
            onPress={() => faction && onShow(faction.id)}
            style={({ pressed }) => [
              styles.card,
              pressed && styles.pressed,
              isTurn && { backgroundColor: ink },
              isOut && styles.out,
            ]}
          >
            <View style={styles.row}>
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
            <View style={styles.row}>
              <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                {...ONE_LINE}
                style={[styles.left, isTurn && styles.onInk]}
              >
                {!faction ? ' ' : isOut ? '出局' : `剩 ${left}`}
              </Text>
              {isLeader && (
                <Text
                  maxFontSizeMultiplier={MAX_FONT_SCALE}
                  {...ONE_LINE}
                  style={[styles.leads, isTurn && styles.onInk]}
                >
                  領先
                </Text>
              )}
              {faction && (
                // There is more to see behind the card
                <Icon name="next" size={14} color={isTurn ? '#FFFFFF' : COLORS.textMuted} />
              )}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', gap: 6 },
  card: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 4,
    paddingVertical: 4,
    borderRadius: 10,
  },
  pressed: { backgroundColor: COLORS.pressed },
  out: { opacity: 0.4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  side: { fontSize: 17, fontWeight: 'bold' },
  name: { flexShrink: 1, fontSize: 12.5, color: COLORS.text },
  left: { fontSize: 14, color: COLORS.text },
  leads: { flexShrink: 1, fontSize: 12.5, color: COLORS.warning, fontWeight: 'bold' },
  onInk: { color: '#FFFFFF' },
});
