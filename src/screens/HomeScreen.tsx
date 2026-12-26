/**
 * HomeScreen - Pick a game, or go on with the unfinished one
 */

import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { findGame } from '../games';
import { isPlayUnfinished, useBoardGames } from '../store/boardGames';
import { isUnfinished, modeFor, useGameStore } from '../store/gameStore';
import { canPlayOnline } from '../store/onlineStore';
import { seatsAtTable } from '../store/play';
import { AppTitle } from '../components/AppTitle';
import { Button } from '../components/Button';
import { ICON_BUTTON_SIZE, IconButton } from '../components/IconButton';
import { GameRulesDialog } from '../components/GameRulesDialog';
import { RulesDialog } from '../components/RulesDialog';
import { DARK_CHESS, GAMES, HomeGame } from '../ui/games';
import { COLORS, MAX_FONT_SCALE, ONE_LINE, SHORT_SCREEN } from '../ui/theme';

interface HomeScreenProps {
  games?: HomeGame[];
  onContinue: (gameId: string) => void;
  onOpen: (gameId: string) => void;
  /** Go into a room on another phone */
  onJoin: () => void;
  onPastGames: () => void;
  onSettings: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  games = GAMES,
  onContinue,
  onOpen,
  onJoin,
  onPastGames,
  onSettings,
}) => {
  const { others, match } = useGameStore();
  const isShort = useWindowDimensions().height < SHORT_SCREEN;
  const [showRules, setShowRules] = useState(false);
  const { plays, lastGameId, others: othersByGame } = useBoardGames();
  // The one on the screen last comes first; what is left of the others is at their own tables
  const unfinished = [...games]
    .sort((a, b) => Number(b.id === lastGameId) - Number(a.id === lastGameId))
    .find(({ id }) => (id === DARK_CHESS ? isUnfinished({ match }) : isPlayUnfinished(plays[id])));
  /** Whose rules the question mark shows; none is dark chess */
  const lastGame = lastGameId === null ? undefined : findGame(lastGameId);
  const isOnly = games.length === 1;
  const emblemSize = isOnly ? 156 : isShort ? 66 : 104;

  return (
    <View style={styles.screen}>
      <View style={styles.corner}>
        {canPlayOnline && (
          <Pressable
            accessibilityRole="button"
            onPress={onJoin}
            style={({ pressed }) => [styles.join, pressed && styles.pressed]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={styles.joinText}>
              加入
            </Text>
          </Pressable>
        )}
        <View style={styles.spacer} />
        <IconButton icon="history" label="歷史對局" onPress={onPastGames} />
        <IconButton icon="help" label="玩法" onPress={() => setShowRules(true)} />
        <IconButton icon="gear" label="設定" onPress={onSettings} />
      </View>
      <ScrollView contentContainerStyle={[styles.content, isShort && styles.shortContent]}>
        <AppTitle />
        <View style={[styles.games, isShort && styles.shortGames]}>
          {games.map(({ id, name, Emblem }) => (
            <Pressable
              key={id}
              accessibilityRole="button"
              accessibilityLabel={name}
              onPress={() => onOpen(id)}
              style={({ pressed }) => [
                styles.game,
                isOnly && styles.onlyGame,
                isShort && styles.shortGame,
                pressed && styles.pressed,
              ]}
            >
              <View importantForAccessibility="no-hide-descendants">
                <Emblem size={emblemSize} />
              </View>
              <Text
                {...ONE_LINE}
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[styles.name, isOnly && styles.onlyName]}
              >
                {name}
              </Text>
            </Pressable>
          ))}
        </View>
        {unfinished && (
          <Button
            kind="primary"
            label={isOnly ? '繼續' : `繼續${unfinished.name}`}
            onPress={() => onContinue(unfinished.id)}
          />
        )}
      </ScrollView>

      {showRules && !lastGame && (
        <RulesDialog mode={modeFor(others)} onClose={() => setShowRules(false)} />
      )}
      {showRules && lastGame && (
        <GameRulesDialog
          game={lastGame}
          playerCount={seatsAtTable(lastGame, othersByGame[lastGame.id]).includes('empty') ? 2 : 3}
          onClose={() => setShowRules(false)}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center' },
  corner: {
    flexDirection: 'row',
    paddingHorizontal: 10,
    paddingTop: 6,
  },
  join: {
    minHeight: ICON_BUTTON_SIZE,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  joinText: { fontSize: 16, color: COLORS.accent },
  spacer: { flex: 1 },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingTop: 8,
    // Level with the middle of the whole screen, corner included
    paddingBottom: 50,
    gap: 28,
  },
  shortContent: { paddingBottom: 12, gap: 12 },
  games: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', rowGap: 10 },
  shortGames: { rowGap: 0 },
  game: { width: '50%', alignItems: 'center', paddingVertical: 8, gap: 8, borderRadius: 16 },
  onlyGame: { width: 200, paddingVertical: 14 },
  shortGame: { paddingVertical: 5, gap: 4 },
  pressed: { backgroundColor: COLORS.pressed },
  name: { fontSize: 19, fontWeight: 'bold', color: COLORS.text },
  onlyName: { fontSize: 24 },
});
