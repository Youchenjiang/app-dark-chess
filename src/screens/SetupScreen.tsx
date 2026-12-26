/**
 * SetupScreen - What the next game is played with: opponents, level and cheats
 */

import React from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { Button } from '../components/Button';
import { ChoiceRow, SWITCH } from '../components/ChoiceRow';
import { FactionColor } from '../core/types';
import {
  GameRecord,
  NO_GAMES,
  SIDE_COLORS,
  canPlayOnline,
  canTeamUp,
  fitCheat,
  fitOpponent,
  recordKey,
  useGameStore,
} from '../store/gameStore';
import { ORDER_NAMES, factionName } from '../ui/labels';
import { COLORS, MAX_READING_SCALE } from '../ui/theme';

function describeRecord({ wins, losses, draws }: GameRecord = NO_GAMES): string {
  return wins + losses + draws === 0 ? '還沒下過' : `${wins} 勝 ${losses} 敗 ${draws} 和`;
}

export const SetupScreen: React.FC<{ onHome: () => void }> = ({ onHome }) => {
  const { currentMode: mode, records } = useGameStore();
  const { opponent: chosen, setOpponent, level, setLevel, teamsUp, setTeamsUp } = useGameStore();
  const { cheats, setCheats, cheat, setCheat } = useGameStore();
  const opponent = fitOpponent(chosen, mode);
  const isComputer = opponent === 'computer';
  const hasTeamChoice = canTeamUp(mode, opponent);
  const isTeam = hasTeamChoice && teamsUp;
  const { color, order } = fitCheat(cheat, mode);

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Text
        maxFontSizeMultiplier={MAX_READING_SCALE}
        accessibilityRole="header"
        style={styles.title}
      >
        {mode.name}
      </Text>
      <ChoiceRow
        label="對手"
        value={opponent}
        onChange={setOpponent}
        choices={[
          { value: 'computer', label: '電腦' },
          { value: 'people', label: '朋友' },
          ...(canPlayOnline(mode) ? [{ value: 'online' as const, label: '聯機' }] : []),
        ]}
      />
      {isComputer && (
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
          choices={SWITCH}
        />
      )}
      {isComputer && (
        <ChoiceRow
          label="模式"
          value={cheats ? 'cheat' : 'normal'}
          onChange={value => setCheats(value === 'cheat')}
          choices={[
            { value: 'normal', label: '正常' },
            { value: 'cheat', label: '作弊' },
          ]}
        />
      )}
      {isComputer && cheats && (
        <>
          <ChoiceRow<FactionColor | 'any'>
            label="你的陣營"
            value={color ?? 'any'}
            onChange={value => setCheat({ ...cheat, color: value === 'any' ? null : value, order })}
            choices={[
              { value: 'any', label: '不選' },
              ...SIDE_COLORS[mode.id].map(side => ({
                value: side,
                label: factionName(side).charAt(0),
              })),
            ]}
          />
          <ChoiceRow
            label="你的順序"
            value={String(order)}
            onChange={value => setCheat({ ...cheat, color, order: Number(value) })}
            choices={ORDER_NAMES.slice(0, mode.playerCount).map((label, i) => ({
              value: String(i),
              label,
            }))}
          />
          <ChoiceRow
            label="你偷看"
            value={cheat.peeks ? 'on' : 'off'}
            onChange={value => setCheat({ ...cheat, peeks: value === 'on' })}
            choices={SWITCH}
          />
          <ChoiceRow
            label="電腦偷看"
            value={cheat.computerPeeks ? 'on' : 'off'}
            onChange={value => setCheat({ ...cheat, computerPeeks: value === 'on' })}
            choices={SWITCH}
          />
        </>
      )}
      {isComputer && (
        <Text maxFontSizeMultiplier={MAX_READING_SCALE} testID="record" style={styles.note}>
          {cheats ? '不計戰績' : describeRecord(records[recordKey(mode.id, level, isTeam)])}
        </Text>
      )}
      <Button kind="primary" label="完成" onPress={onHome} style={styles.back} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  screen: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    paddingHorizontal: 24,
    paddingVertical: 28,
    gap: 14,
  },
  title: {
    marginBottom: 10,
    fontSize: 28,
    fontWeight: 'bold',
    textAlign: 'center',
    color: COLORS.text,
  },
  note: { fontSize: 15, lineHeight: 22, textAlign: 'center', color: COLORS.textMuted },
  back: { marginTop: 10 },
});
