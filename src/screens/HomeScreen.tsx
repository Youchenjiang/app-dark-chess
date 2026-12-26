/**
 * HomeScreen - Pick a mode and start, with the last setup kept in one line
 */

import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { canTeamUp, fitOpponent, useGameStore } from '../store/gameStore';
import { GAME_MODES } from '../core/GameModes';
import { FactionColor, GameMode } from '../core/types';
import { Button } from '../components/Button';
import { Icon, IconButton } from '../components/IconButton';
import { SampleDisc } from '../components/PieceDisc';
import { RestartDialog } from '../components/RestartDialog';
import { RulesDialog } from '../components/RulesDialog';
import { describeSetup } from '../ui/labels';
import { COLORS, MAX_FONT_SCALE, MAX_READING_SCALE, ONE_LINE, SHORT_SCREEN } from '../ui/theme';

/** One piece for each side that plays */
const MODES: { mode: GameMode; spoken: string; pieces: [FactionColor, string][] }[] = [
  {
    mode: GAME_MODES.threeKingdoms,
    spoken: '三個人玩',
    pieces: [
      ['green', '帥'],
      ['red', '俥'],
      ['black', '馬'],
    ],
  },
  {
    mode: GAME_MODES.classic,
    spoken: '兩個人玩',
    pieces: [
      ['red', '帥'],
      ['black', '將'],
    ],
  },
];

interface HomeScreenProps {
  onPlay: () => void;
  /** Find the others before the game can start */
  onOnline: () => void;
  onSetup: () => void;
  onPastGames: () => void;
  onSettings: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  onPlay,
  onOnline,
  onSetup,
  onPastGames,
  onSettings,
}) => {
  const { currentMode, setMode, newMatch, match } = useGameStore();
  const { opponent: chosen, level, teamsUp, cheats } = useGameStore();
  const opponent = fitOpponent(chosen, currentMode);
  const isShort = useWindowDimensions().height < SHORT_SCREEN;
  const [showRules, setShowRules] = useState(false);
  const [askRestart, setAskRestart] = useState(false);
  const canContinue = !!match && match.status !== 'ended' && (match.turnCount ?? 0) > 0;
  const setup = describeSetup({
    opponent,
    level,
    teamsUp: teamsUp && canTeamUp(currentMode, opponent),
    cheats,
  });

  const start = () => {
    newMatch();
    onPlay();
  };

  return (
    <View style={styles.screen}>
      <View style={styles.corner}>
        <IconButton icon="history" label="歷史對局" onPress={onPastGames} />
        <IconButton icon="help" label="玩法" onPress={() => setShowRules(true)} />
        <IconButton icon="gear" label="設定" onPress={onSettings} />
      </View>
      <ScrollView contentContainerStyle={[styles.content, isShort && styles.shortContent]}>
        <Text
          {...ONE_LINE}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          accessibilityRole="header"
          style={[styles.title, isShort && styles.shortTitle]}
        >
          三人成棋
        </Text>

        <View style={styles.modes}>
          {MODES.map(({ mode, spoken, pieces }) => {
            const isChosen = mode.id === currentMode.id;
            return (
              <Pressable
                key={mode.id}
                accessibilityRole="radio"
                accessibilityLabel={`${mode.name}，${spoken}`}
                accessibilityState={{ checked: isChosen }}
                onPress={() => setMode(mode)}
                style={[styles.mode, isChosen && styles.modeChosen]}
              >
                <View style={styles.pieces} importantForAccessibility="no-hide-descendants">
                  {pieces.map(([color, glyph]) => (
                    <SampleDisc key={color} type="King" color={color} glyph={glyph} size={36} />
                  ))}
                </View>
                <Text
                  {...ONE_LINE}
                  maxFontSizeMultiplier={MAX_FONT_SCALE}
                  style={[styles.modeName, isChosen && styles.modeNameChosen]}
                >
                  {mode.name}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`更改對局設定，現在是${setup}`}
          onPress={onSetup}
          style={({ pressed }) => [styles.setup, pressed && styles.pressed]}
        >
          <Text
            {...ONE_LINE}
            maxFontSizeMultiplier={MAX_READING_SCALE}
            testID="setup"
            style={styles.setupText}
          >
            {setup}
          </Text>
          <Icon name="next" size={20} color={COLORS.textMuted} />
        </Pressable>

        <View style={styles.actions}>
          {canContinue && (
            <Button
              kind="primary"
              label={match.mode.id === currentMode.id ? '繼續' : `繼續${match.mode.name}`}
              onPress={onPlay}
            />
          )}
          <Button
            kind={canContinue ? 'quiet' : 'primary'}
            label={canContinue ? '新的一局' : '開始'}
            onPress={
              // A game with other phones leaves the unfinished one alone
              opponent === 'online' ? onOnline : canContinue ? () => setAskRestart(true) : start
            }
          />
        </View>
      </ScrollView>

      {askRestart && <RestartDialog onConfirm={start} onCancel={() => setAskRestart(false)} />}
      {showRules && <RulesDialog mode={currentMode} onClose={() => setShowRules(false)} />}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center' },
  corner: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: 10,
    paddingTop: 6,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingTop: 8,
    // Level with the middle of the whole screen, corner included
    paddingBottom: 58,
    gap: 22,
  },
  shortContent: { paddingBottom: 16, gap: 14 },
  title: {
    marginBottom: 14,
    // No letter spacing: Android versions differ in where they put the space at the ends, which
    // moved the title off centre. Four characters fit a 320 dp wide phone at the largest size.
    fontSize: 48,
    fontWeight: 'bold',
    textAlign: 'center',
    color: COLORS.text,
  },
  shortTitle: { marginBottom: 0, fontSize: 42 },
  modes: { flexDirection: 'row', gap: 12 },
  mode: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 16,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  modeChosen: { borderColor: COLORS.accent, backgroundColor: COLORS.surface },
  pieces: { flexDirection: 'row', gap: 4, marginBottom: 10 },
  modeName: { fontSize: 19, fontWeight: 'bold', color: COLORS.textMuted },
  modeNameChosen: { color: COLORS.text },
  setup: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    gap: 4,
    borderRadius: 12,
  },
  setupText: { flexShrink: 1, fontSize: 17, color: COLORS.text },
  pressed: { backgroundColor: COLORS.pressed },
  actions: { gap: 12 },
});
