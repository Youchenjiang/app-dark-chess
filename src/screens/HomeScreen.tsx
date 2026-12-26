/**
 * HomeScreen - Pick a mode, read the rules, start or continue a game
 */

import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import {
  GameRecord,
  NO_GAMES,
  canTeamUp,
  fitCheat,
  recordKey,
  useGameStore,
} from '../store/gameStore';
import { GAME_MODES } from '../core/GameModes';
import { GameMode } from '../core/types';
import { Button } from '../components/Button';
import { CheatDialog } from '../components/CheatDialog';
import { ChoiceRow } from '../components/ChoiceRow';
import { SampleDisc } from '../components/PieceDisc';
import { RestartDialog } from '../components/RestartDialog';
import { RulesDialog } from '../components/RulesDialog';
import { describeCheat } from '../ui/labels';
import { COLORS, MAX_READING_SCALE, SHORT_SCREEN } from '../ui/theme';

/** Tall enough for the row of pieces above every button */
const ROOM_FOR_PIECES = 780;

const MODES: { mode: GameMode; note: string }[] = [
  { mode: GAME_MODES.threeKingdoms, note: '三方對戰・棋子不分大小' },
  { mode: GAME_MODES.classic, note: '兩方對戰・大吃小' },
];

function describeRecord({ wins, losses, draws }: GameRecord = NO_GAMES): string {
  return wins + losses + draws === 0
    ? '這個設定還沒下過'
    : `你的戰績：${wins} 勝 ${losses} 敗 ${draws} 和`;
}

export const HomeScreen: React.FC<{ onPlay: () => void; onSettings: () => void }> = ({
  onPlay,
  onSettings,
}) => {
  const { currentMode, setMode, opponent, setOpponent, level, setLevel, newMatch, match } =
    useGameStore();
  const { records, teamsUp, setTeamsUp } = useGameStore();
  const { cheats, setCheats, cheat, setCheat } = useGameStore();
  const [showCheat, setShowCheat] = useState(false);
  const isCheating = cheats && opponent === 'computer';
  const hasTeamChoice = canTeamUp(currentMode, opponent);
  const isTeam = hasTeamChoice && teamsUp;
  const { height } = useWindowDimensions();
  const isShort = height < SHORT_SCREEN;
  const [showRules, setShowRules] = useState(false);
  const canContinue = !!match && match.status !== 'ended' && (match.turnCount ?? 0) > 0;

  const [askRestart, setAskRestart] = useState(false);
  const start = () => {
    newMatch();
    onPlay();
  };

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      {height >= ROOM_FOR_PIECES && (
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
        style={[styles.title, isShort && styles.shortTitle]}
      >
        暗棋
      </Text>
      {!isShort && (
        <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.subtitle}>
          翻開棋子，看你是哪一方
        </Text>
      )}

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
                {!isShort && (
                  <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.modeNote}>
                    {note}
                  </Text>
                )}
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
      {hasTeamChoice && (
        <ChoiceRow
          label="電腦聯手"
          value={teamsUp ? 'on' : 'off'}
          onChange={value => setTeamsUp(value === 'on')}
          choices={[
            { value: 'off', label: '關' },
            { value: 'on', label: '開' },
          ]}
        />
      )}
      {opponent === 'computer' && (
        <ChoiceRow
          label="模式"
          value={cheats ? 'cheat' : 'normal'}
          onChange={value => {
            setCheats(value === 'cheat');
            setShowCheat(value === 'cheat'); // Pressing it again changes what was picked
          }}
          choices={[
            { value: 'normal', label: '正常' },
            { value: 'cheat', label: '作弊' },
          ]}
        />
      )}
      {isTeam && (
        <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.record}>
          兩個電腦會優先對付你，比較難贏
        </Text>
      )}
      {opponent === 'computer' && (
        <Text maxFontSizeMultiplier={MAX_READING_SCALE} testID="record" style={styles.record}>
          {isCheating
            ? `${describeCheat(fitCheat(cheat, currentMode))}，不計戰績`
            : describeRecord(records[recordKey(currentMode.id, level, isTeam)])}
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
          <Button label="設定" style={styles.half} onPress={onSettings} />
        </View>
      </View>

      {askRestart && <RestartDialog onConfirm={start} onCancel={() => setAskRestart(false)} />}
      {showCheat && (
        <CheatDialog
          mode={currentMode}
          cheat={cheat}
          onChange={setCheat}
          onClose={() => setShowCheat(false)}
        />
      )}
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
  shortTitle: { fontSize: 36 },
  subtitle: { fontSize: 16, textAlign: 'center', color: COLORS.textMuted, marginBottom: 6 },
  modes: { gap: 10 },
  mode: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingVertical: 10,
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
