/**
 * PlayTableScreen - Who plays the next round of a game that plugs in
 */

import React, { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import type { AnyGame } from '../games';
import { Button } from '../components/Button';
import { Dialog } from '../components/Dialog';
import { SeatsLayout } from '../components/SeatsLayout';
import { StartButtons } from '../components/StartButtons';
import { NO_RECORD, isPlayUnfinished, playRecordKey, useBoardGames } from '../store/boardGames';
import { seatsAtTable } from '../store/play';
import { isSolo, needsRoom, playersAt } from '../store/seats';
import { describeRecord } from '../ui/labels';
import { COLORS, MAX_READING_SCALE } from '../ui/theme';

interface PlayTableScreenProps {
  game: AnyGame;
  onHome: () => void;
  onPlay: () => void;
  /** Wait for people on other phones first */
  onWait: () => void;
}

export const PlayTableScreen: React.FC<PlayTableScreenProps> = ({
  game,
  onHome,
  onPlay,
  onWait,
}) => {
  const { others: allOthers, setOther, plays, records, start } = useBoardGames();
  const [showRecord, setShowRecord] = useState(false);
  const others = seatsAtTable(game, allOthers[game.id]);
  const closeRecord = () => setShowRecord(false);

  return (
    <>
      <SeatsLayout
        title={game.name}
        others={others}
        canBeEmpty={game.playerCounts.includes(2)}
        onChange={(index, seat) => setOther(game.id, index, seat)}
        onHome={onHome}
        corner={
          isSolo(others)
            ? { text: '戰績', spoken: '戰績', onPress: () => setShowRecord(true) }
            : undefined
        }
      >
        {needsRoom(others) ? (
          // A game with other phones leaves the unfinished one alone
          <Button kind="primary" label="開始" onPress={onWait} />
        ) : (
          <StartButtons
            isUnfinished={isPlayUnfinished(plays[game.id])}
            isChanged={plays[game.id]?.seats.join() !== playersAt(others).join()}
            onStart={() => {
              start(game.id);
              onPlay();
            }}
            onContinue={onPlay}
          />
        )}
      </SeatsLayout>
      {showRecord && (
        <Dialog
          title="戰績"
          onClose={closeRecord}
          footer={<Button kind="primary" label="知道了" onPress={closeRecord} />}
        >
          <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.record}>
            {describeRecord(records[playRecordKey(game.id, others)] ?? NO_RECORD)}
          </Text>
        </Dialog>
      )}
    </>
  );
};

const styles = StyleSheet.create({
  record: { fontSize: 18, textAlign: 'center', color: COLORS.text },
});
