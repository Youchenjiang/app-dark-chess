/**
 * PastGamesScreen - The latest decided games; a press plays one back
 */

import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Icon, IconButton } from '../components/IconButton';
import { findGame } from '../games';
import { useBoardGames } from '../store/boardGames';
import { useGameStore } from '../store/gameStore';
import { PAST_GAMES_LIMIT, ReplayGame } from '../store/pastGames';
import type { Play } from '../store/play';
import {
  describeOutcome,
  describePastPlay,
  describePastSetup,
  describeWhen,
  factionName,
} from '../ui/labels';
import { COLORS, FACTION_INK, MAX_FONT_SCALE, MAX_READING_SCALE, ONE_LINE } from '../ui/theme';

interface PastGamesScreenProps {
  onHome: () => void;
  onOpen: (game: ReplayGame) => void;
  onOpenPlay: (play: Play) => void;
}

export const PastGamesScreen: React.FC<PastGamesScreenProps> = ({ onHome, onOpen, onOpenPlay }) => {
  const { pastGames, openPastGame } = useGameStore();
  const now = Date.now();

  const { pastPlays, openPastPlay } = useBoardGames();

  // Two lists on the phone, one for the person
  const games = [
    ...pastGames.map(game => ({
      ...game,
      setup: describePastSetup(game),
      open: async () => {
        const replay = await openPastGame(game.id);
        if (replay) onOpen(replay);
      },
    })),
    ...pastPlays.map(past => ({
      ...past,
      setup: describePastPlay(findGame(past.gameId)?.name ?? '', past.seats),
      open: async () => {
        const play = await openPastPlay(past.id);
        if (play) onOpenPlay(play);
      },
    })),
  ]
    .sort((a, b) => b.endedAt - a.endedAt)
    .slice(0, PAST_GAMES_LIMIT);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <IconButton icon="home" label="選單" onPress={onHome} />
        <Text
          maxFontSizeMultiplier={MAX_READING_SCALE}
          accessibilityRole="header"
          style={styles.title}
        >
          歷史對局
        </Text>
        {/* Keeps the title in the middle */}
        <View style={styles.balance} />
      </View>
      <ScrollView contentContainerStyle={styles.list}>
        {games.length === 0 && (
          <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.empty}>
            還沒有對局
          </Text>
        )}
        {games.map(game => {
          const outcome = describeOutcome(game);
          const { setup } = game;
          const when = describeWhen(game.endedAt, now);
          const color = game.ownColor ?? game.winnerColor;
          return (
            <Pressable
              key={game.id}
              testID={`past-game-${game.id}`}
              accessibilityRole="button"
              accessibilityLabel={[
                outcome,
                game.ownColor && `你是${factionName(game.ownColor)}`,
                setup,
                when,
              ]
                .filter(Boolean)
                .join('，')}
              onPress={game.open}
              style={({ pressed }) => [styles.game, pressed && styles.pressed]}
            >
              {game.ownColor && (
                <Text
                  maxFontSizeMultiplier={MAX_FONT_SCALE}
                  style={[styles.outcome, game.outcome === 'win' && styles.win]}
                >
                  {outcome}
                </Text>
              )}
              <View style={styles.what}>
                <View style={styles.row}>
                  <Text
                    {...ONE_LINE}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[styles.side, color && { color: FACTION_INK[color] }]}
                  >
                    {game.ownColor ? `你是${factionName(game.ownColor)}` : outcome}
                  </Text>
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={styles.small}>
                    {when}
                  </Text>
                </View>
                <Text {...ONE_LINE} maxFontSizeMultiplier={MAX_FONT_SCALE} style={styles.small}>
                  {setup}
                </Text>
              </View>
              <Icon name="play" size={18} />
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingTop: 4,
  },
  title: {
    flex: 1,
    fontSize: 22,
    fontWeight: 'bold',
    textAlign: 'center',
    color: COLORS.text,
  },
  balance: { width: 44 },
  list: { padding: 14, gap: 8 },
  empty: { marginTop: 40, fontSize: 16, textAlign: 'center', color: COLORS.textMuted },
  game: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 60,
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 12,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
  },
  pressed: { opacity: 0.6 },
  outcome: { fontSize: 20, fontWeight: 'bold', color: COLORS.textMuted },
  win: { color: COLORS.accent },
  what: { flex: 1, gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  side: { flex: 1, fontSize: 15, fontWeight: 'bold', color: COLORS.text },
  small: { fontSize: 13, color: COLORS.textMuted },
});
