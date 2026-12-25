/**
 * HomeScreen - Pick a mode, read the rules, start or continue a game
 */

import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { GameRecord, NO_GAMES, recordKey, useGameStore } from '../store/gameStore';
import { GAME_MODES } from '../core/GameModes';
import { GameMode } from '../core/types';
import { Button } from '../components/Button';
import { ChoiceRow } from '../components/ChoiceRow';
import { SampleDisc } from '../components/PieceDisc';
import { RestartDialog } from '../components/RestartDialog';
import { RulesDialog } from '../components/RulesDialog';
import { COLORS, MAX_READING_SCALE, SHORT_SCREEN } from '../ui/theme';

const MODES: { mode: GameMode; note: string }[] = [
  { mode: GAME_MODES.threeKingdoms, note: '三方對戰・棋子不分大小' },
  { mode: GAME_MODES.classic, note: '兩方對戰・大吃小' },
];

function describeRecord({ wins, losses, draws }: GameRecord = NO_GAMES): string {
  return wins + losses + draws === 0
    ? '這個難度還沒下過'
    : `你的戰績：${wins} 勝 ${losses} 敗 ${draws} 和`;
}

export const HomeScreen: React.FC<{ onPlay: () => void }> = ({ onPlay }) => {
  const { currentMode, setMode, opponent, setOpponent, level, setLevel, newMatch, match } =
    useGameStore();
  const { records, vibrates, setVibrates } = useGameStore();
  const isShort = useWindowDimensions().height < SHORT_SCREEN;
  const [showRules, setShowRules] = useState(false);
  const canContinue = !!match && match.status !== 'ended' && (match.turnCount ?? 0) > 0;

  const [askRestart, setAskRestart] = useState(false);
  const start = () => {
    newMatch();
    onPlay();
  };

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      {!isShort && (
        <View style={styles.pieces} importantForAccessibility="no-hide-descendants">
          <SampleDisc type="King" color="green" glyph="帥" size={52} />
          <SampleDisc type="Rook" color="red" glyph="俥" size={52} />
          <SampleDisc type="Pawn" color="black" size={52} />
          <SampleDisc type="Horse" color="black" glyph="馬" size={52} />
        </View>
      )}
      <Text
        maxFontSizeMultiplier={MAX_READING_SCALE}
        accessibilityRole="header"
        style={styles.title}
      >
        暗棋
      </Text>
      <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.subtitle}>
        翻開棋子，看你是哪一方
      </Text>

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
                <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.modeName}>
                  {mode.name}
                </Text>
                <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.modeNote}>
                  {note}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      <ChoiceRow
        label="對手"
        value={opponent}
        onChange={setOpponent}
        choices={[
          { value: 'computer', label: '跟電腦玩' },
          { value: 'people', label: '和朋友玩' },
        ]}
      />
      {opponent === 'computer' && (
        <ChoiceRow
          label="難度"
          value={level}
          onChange={setLevel}
          choices={[
            { value: 'easy', label: '簡單' },
            { value: 'normal', label: '普通' },
            { value: 'hard', label: '困難' },
          ]}
        />
      )}
      {opponent === 'computer' && (
        <Text maxFontSizeMultiplier={MAX_READING_SCALE} testID="record" style={styles.record}>
          {describeRecord(records[recordKey(currentMode.id, level)])}
        </Text>
      )}

      <View style={styles.actions}>
        {canContinue && (
          <Button kind="primary" label={`繼續上一局（${match.mode.name}）`} onPress={onPlay} />
        )}
        <Button
          kind={canContinue ? 'quiet' : 'primary'}
          label="開始新的一局"
          onPress={canContinue ? () => setAskRestart(true) : start}
        />
        <View style={styles.pair}>
          <Button label="看玩法" style={styles.half} onPress={() => setShowRules(true)} />
          <Button
            label={vibrates ? '震動：開' : '震動：關'}
            style={styles.half}
            onPress={() => setVibrates(!vibrates)}
          />
        </View>
      </View>

      {askRestart && <RestartDialog onConfirm={start} onCancel={() => setAskRestart(false)} />}
      {showRules && <RulesDialog modeId={currentMode.id} onClose={() => setShowRules(false)} />}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  screen: {
    flexGrow: 1,
    justifyContent: 'center',
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    paddingHorizontal: 24,
    paddingVertical: 16,
    gap: 10,
  },
  pieces: { flexDirection: 'row', justifyContent: 'center', gap: 12 },
  title: {
    fontSize: 50,
    fontWeight: 'bold',
    letterSpacing: 10,
    textAlign: 'center',
    color: COLORS.text,
  },
  subtitle: { fontSize: 16, textAlign: 'center', color: COLORS.textMuted, marginBottom: 6 },
  modes: { gap: 10 },
  mode: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingVertical: 12,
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
  record: { fontSize: 15, textAlign: 'center', color: COLORS.textMuted },
  pair: { flexDirection: 'row', gap: 10 },
  half: { flex: 1, paddingHorizontal: 8 },
  actions: { marginTop: 8, gap: 10 },
});
