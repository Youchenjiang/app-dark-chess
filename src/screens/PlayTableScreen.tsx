/**
 * PlayTableScreen - Who plays the next round of a game that plugs in
 */

import React, { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import type { AnyGame } from '../games';
import { Button } from '../components/Button';
import { Dialog } from '../components/Dialog';
import { PlayMoreDialog } from '../components/PlayMoreDialog';
import { SeatsLayout } from '../components/SeatsLayout';
import { StartButtons } from '../components/StartButtons';
import { NO_RECORD, isPlayUnfinished, playRecordKey, useBoardGames } from '../store/boardGames';
import { seatsAtTable, variantAtTable } from '../store/play';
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
  const { variants, setVariant } = useBoardGames();
  const [showCorner, setShowCorner] = useState(false);
  const others = seatsAtTable(game, allOthers[game.id]);
  const play = plays[game.id];
  const variant = variantAtTable(game, variants[game.id]);
  // A game from before the usual board was another one is not a changed choice
  const isOtherBoard = !!play && !!variants[game.id] && game.variantOf?.(play.state) !== variant;
  const isChanged = !!play && (play.seats.join() !== playersAt(others).join() || isOtherBoard);
  const record = isSolo(others)
    ? describeRecord(records[playRecordKey(game.id, others)] ?? NO_RECORD)
    : undefined;
  const cornerText = variant ? '更多' : record ? '戰績' : null;
  const closeCorner = () => setShowCorner(false);

  return (
    <>
      <SeatsLayout
        title={game.name}
        others={others}
        canBeEmpty={game.playerCounts.includes(2)}
        onChange={(index, seat) => setOther(game.id, index, seat)}
        onHome={onHome}
        corner={
          cornerText
            ? { text: cornerText, spoken: cornerText, onPress: () => setShowCorner(true) }
            : undefined
        }
      >
        {needsRoom(others) ? (
          // A game with other phones leaves the unfinished one alone
          <Button kind="primary" label="開始" onPress={onWait} />
        ) : (
          <StartButtons
            isUnfinished={isPlayUnfinished(play)}
            isChanged={isChanged}
            onStart={() => {
              start(game.id);
              onPlay();
            }}
            onContinue={onPlay}
          />
        )}
      </SeatsLayout>
      {showCorner && game.variants && variant && (
        <PlayMoreDialog
          variants={game.variants}
          variant={variant}
          onChoose={id => setVariant(game.id, id)}
          record={record}
          onClose={closeCorner}
        />
      )}
      {showCorner && !variant && (
        <Dialog
          title="戰績"
          onClose={closeCorner}
          footer={<Button kind="primary" label="知道了" onPress={closeCorner} />}
        >
          <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.record}>
            {record}
          </Text>
        </Dialog>
      )}
    </>
  );
};

const styles = StyleSheet.create({
  record: { fontSize: 18, textAlign: 'center', color: COLORS.text },
});
