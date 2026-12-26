/**
 * PlayerCards - Everybody's side and the one number that matters. Only whoever plays now is
 * filled in; a card with more behind it has an arrow.
 */

import React from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { FactionColor } from '../core/types';
import { factionName } from '../ui/labels';
import { COLORS, FACTION_INK, MAX_FONT_SCALE, ONE_LINE } from '../ui/theme';
import { Icon } from './IconButton';

export interface PlayerCardItem {
  /** Null while the side is not decided */
  color: FactionColor | null;
  name: string;
  /** Such as 剩 8 */
  text: string;
  /** The same for screen readers, when there is more to say */
  spoken?: string;
  isTurn: boolean;
  isOut: boolean;
  /** Said beside the number while it counts */
  leads?: boolean;
  /** What a press shows, for screen readers, and the press itself */
  hint?: string;
  onPress?: () => void;
}

/** Heights at normal text size: fixed, so that no word that appears moves the board */
const NAME_ROW = 25;
const COUNT_ROW = 21;

export const PlayerCards: React.FC<{ players: PlayerCardItem[] }> = ({ players }) => {
  const scale = Math.min(useWindowDimensions().fontScale, MAX_FONT_SCALE);
  const height = Math.round(NAME_ROW * scale) + Math.round(COUNT_ROW * scale) + 8;
  return (
    <View style={styles.strip}>
      {players.map((player, index) => {
        const { color, name, text, spoken, isTurn, isOut, leads, hint, onPress } = player;
        const ink = color ? FACTION_INK[color] : COLORS.textMuted;
        const side = color ? factionName(color) : '未定';
        return (
          <Pressable
            key={index}
            testID={`player-${index}`}
            accessible
            accessibilityRole={onPress ? 'button' : undefined}
            accessibilityLabel={[side, name, isOut ? '出局' : (spoken ?? text)]
              .filter(part => part?.trim())
              .join('，')}
            accessibilityHint={onPress && hint}
            accessibilityState={{ selected: isTurn }}
            disabled={!onPress}
            onPress={onPress}
            style={({ pressed }) => [
              styles.card,
              { height },
              pressed && styles.pressed,
              isTurn && { backgroundColor: ink },
              isOut && styles.out,
            ]}
          >
            <View style={[styles.row, { height: Math.round(NAME_ROW * scale) }]}>
              <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                {...ONE_LINE}
                style={[styles.side, { color: ink }, isTurn && styles.onInk]}
              >
                {side}
              </Text>
              <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                {...ONE_LINE}
                style={[styles.name, isTurn && styles.onInk]}
              >
                {name}
              </Text>
            </View>
            {(isOut || !!text.trim() || leads || onPress) && (
              <View style={[styles.row, { height: Math.round(COUNT_ROW * scale) }]}>
                <Text
                  maxFontSizeMultiplier={MAX_FONT_SCALE}
                  {...ONE_LINE}
                  style={[styles.left, isTurn && styles.onInk]}
                >
                  {isOut ? '出局' : text}
                </Text>
                {leads && (
                  <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    {...ONE_LINE}
                    style={[styles.leads, isTurn && styles.onInk]}
                  >
                    領先
                  </Text>
                )}
                {onPress && (
                  // There is more to see behind the card
                  <Icon name="next" size={14} color={isTurn ? '#FFFFFF' : COLORS.textMuted} />
                )}
              </View>
            )}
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
    justifyContent: 'center',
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
