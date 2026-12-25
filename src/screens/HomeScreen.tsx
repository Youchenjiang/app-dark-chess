/**
 * HomeScreen - Pick a mode, read the rules, start or continue a game
 */

import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useGameStore } from '../store/gameStore';
import { GAME_MODES } from '../core/GameModes';
import { GameMode } from '../core/types';
import { Button } from '../components/Button';
import { RulesDialog } from '../components/RulesDialog';
import { COLORS } from '../ui/theme';

const MODES: { mode: GameMode; note: string }[] = [
  { mode: GAME_MODES.threeKingdoms, note: '3 人對戰・棋子不分大小' },
  { mode: GAME_MODES.classic, note: '2 人對戰・大吃小' },
];

export const HomeScreen: React.FC<{ onPlay: () => void }> = ({ onPlay }) => {
  const { currentMode, setMode, newMatch, match } = useGameStore();
  const [showRules, setShowRules] = useState(false);
  const canContinue = !!match && match.status !== 'ended' && (match.turnCount ?? 0) > 0;

  const start = () => {
    newMatch();
    onPlay();
  };

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Text accessibilityRole="header" style={styles.title}>
        暗棋
      </Text>
      <Text style={styles.subtitle}>翻開棋子，看你是哪一方</Text>

      <View style={styles.modes}>
        {MODES.map(({ mode, note }) => {
          const isChosen = mode.id === currentMode.id;
          return (
            <Pressable
              key={mode.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: isChosen }}
              onPress={() => setMode(mode)}
              style={[styles.mode, isChosen && styles.modeChosen]}
            >
              <View style={[styles.radio, isChosen && styles.radioChosen]} />
              <View style={styles.modeText}>
                <Text style={styles.modeName}>{mode.name}</Text>
                <Text style={styles.modeNote}>{note}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.actions}>
        {canContinue && (
          <Button kind="primary" label={`繼續上一局（${match.mode.name}）`} onPress={onPlay} />
        )}
        <Button kind={canContinue ? 'quiet' : 'primary'} label="開始新的一局" onPress={start} />
        <Button label="看玩法" onPress={() => setShowRules(true)} />
      </View>

      {showRules && <RulesDialog modeId={currentMode.id} onClose={() => setShowRules(false)} />}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  screen: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 12 },
  title: {
    fontSize: 60,
    fontWeight: 'bold',
    letterSpacing: 10,
    textAlign: 'center',
    color: COLORS.text,
  },
  subtitle: { fontSize: 16, textAlign: 'center', color: COLORS.textMuted, marginBottom: 20 },
  modes: { gap: 12 },
  mode: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 18,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: COLORS.line,
    backgroundColor: COLORS.surface,
  },
  modeChosen: { borderColor: COLORS.accent, backgroundColor: '#FFFFFF' },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: COLORS.line,
    marginRight: 14,
  },
  radioChosen: { borderWidth: 7, borderColor: COLORS.accent },
  modeText: { flex: 1 },
  modeName: { fontSize: 21, fontWeight: 'bold', color: COLORS.text },
  modeNote: { fontSize: 15, color: COLORS.textMuted, marginTop: 3 },
  actions: { marginTop: 16, gap: 10 },
});
