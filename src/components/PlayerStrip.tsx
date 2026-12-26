/**
 * PlayerStrip - Each player's side and pieces left. Only whoever plays now is filled in, and a
 * tap shows which pieces are gone.
 */

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { getCaptureLeader } from '../core/GameEngine';
import { Match } from '../core/types';
import { countPieces, factionName, getPlayerFaction, isCountNear } from '../ui/labels';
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
              {faction && !isOut && (
                <View style={[styles.piece, { borderColor: ink }]}>
                  <View style={[styles.pieceRing, { borderColor: ink }]} />
                </View>
              )}
              <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                {...ONE_LINE}
                style={[styles.left, isTurn && styles.onInk]}
              >
                {!faction ? ' ' : isOut ? '出局' : `${left}`}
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
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  side: { fontSize: 17, fontWeight: 'bold' },
  name: { flexShrink: 1, fontSize: 12.5, color: COLORS.text },
  /** A plain wooden piece in small */
  piece: {
    width: 14,
    height: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 7,
    borderWidth: 1,
    backgroundColor: COLORS.pieceFace,
  },
  pieceRing: { width: 8, height: 8, borderRadius: 4, borderWidth: 1 },
  left: { fontSize: 15, fontWeight: 'bold', color: COLORS.text },
  leads: { flexShrink: 1, fontSize: 12.5, color: COLORS.warning, fontWeight: 'bold' },
  onInk: { color: '#FFFFFF' },
});
