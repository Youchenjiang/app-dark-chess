/**
 * MoreDialog - What few people change: teamed-up computers, cheat mode, and the record so far
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FactionColor } from '../core/types';
import {
  GameRecord,
  NO_GAMES,
  SIDE_COLORS,
  fitCheat,
  modeFor,
  recordKey,
  useGameStore,
} from '../store/gameStore';
import { canTeamUp, isSolo } from '../store/seats';
import { ORDER_NAMES, factionName } from '../ui/labels';
import { COLORS, MAX_READING_SCALE } from '../ui/theme';
import { Button } from './Button';
import { ChoiceRow, SWITCH } from './ChoiceRow';
import { Dialog } from './Dialog';

function describeRecord({ wins, losses, draws }: GameRecord = NO_GAMES): string {
  return wins + losses + draws === 0 ? '還沒下過' : `${wins} 勝 ${losses} 敗 ${draws} 和`;
}

export const MoreDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { others, teamsUp, setTeamsUp, records } = useGameStore();
  const { cheats, setCheats, cheat, setCheat } = useGameStore();
  const mode = modeFor(others);
  const hasTeamChoice = canTeamUp(others);
  const isAlone = isSolo(others);
  const { color, order } = fitCheat(cheat, mode);
  const isCounted = isAlone && !cheats;

  return (
    <Dialog
      title="更多"
      onClose={onClose}
      footer={<Button kind="primary" label="完成" onPress={onClose} />}
    >
      <View style={styles.rows}>
        {hasTeamChoice && (
          <ChoiceRow
            label="電腦聯手"
            value={teamsUp ? 'on' : 'off'}
            onChange={value => setTeamsUp(value === 'on')}
            choices={SWITCH}
          />
        )}
        <ChoiceRow
          label="作弊"
          value={cheats ? 'on' : 'off'}
          onChange={value => setCheats(value === 'on')}
          choices={SWITCH}
        />
        {cheats && (
          <>
            <ChoiceRow<FactionColor | 'any'>
              label="你的陣營"
              value={color ?? 'any'}
              onChange={value =>
                setCheat({ ...cheat, color: value === 'any' ? null : value, order })
              }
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
              label={isAlone ? '你偷看' : '你們偷看'}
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
        <Text maxFontSizeMultiplier={MAX_READING_SCALE} testID="record" style={styles.note}>
          {isCounted
            ? describeRecord(records[recordKey(mode.id, others, hasTeamChoice && teamsUp)])
            : '不計戰績'}
        </Text>
      </View>
    </Dialog>
  );
};

const styles = StyleSheet.create({
  rows: { gap: 12 },
  note: { fontSize: 15, lineHeight: 22, textAlign: 'center', color: COLORS.textMuted },
});
