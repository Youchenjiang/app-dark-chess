/**
 * PlayScreen - The board of any game that plugs in, with its players, turns and buttons
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Vibration, View } from 'react-native';
import type { AnyGame } from '../games';
import { GameRulesDialog } from '../components/GameRulesDialog';
import { IconButton } from '../components/IconButton';
import { KnockedOutDialog } from '../components/KnockedOutDialog';
import { PassPhone } from '../components/PassPhone';
import { PlayDetail, cardsOf } from '../components/PlayDetail';
import { PlayReplay } from '../components/PlayReplay';
import { PlayResultDialog } from '../components/PlayResultDialog';
import { PlayerCards } from '../components/PlayerCards';
import { RestartDialog } from '../components/RestartDialog';
import { StatusLine } from '../components/StatusLine';
import { Toast } from '../components/Toast';
import { useRoom } from '../components/useRoom';
import { currentPlay, useBoardGames } from '../store/boardGames';
import { Pace, useGameStore } from '../store/gameStore';
import {
  Play,
  areAllOut,
  findComputerToAct,
  findPersonToAct,
  findRecent,
  findUndoStep,
  peopleIn,
} from '../store/play';
import { playsHere } from '../store/seats';
import { gameStyles, useBoardArea } from '../ui/gameLayout';
import { factionName, getPlayerNames } from '../ui/labels';
import { playSound } from '../ui/sounds';

/** Long enough to follow the last move before a computer answers */
const COMPUTER_PAUSE_MS: Record<Pace, number> = { slow: 1300, normal: 700, fast: 400 };
/** The part of that between two actions of one player, such as a throw and the moves after it */
const SAME_PLAYER_PART = 0.6;
/** When the piece of a move has landed, and when everything of the last one is over */
const LANDING_MS = 200;
const WIN_SOUND_DELAY_MS = 550;
const RESULT_DELAY_MS = 1500;
/** People who pass the phone see what their own move did before the board is covered */
const COVER_DELAY_MS = 1200;

interface PlayScreenProps {
  game: AnyGame;
  onHome: () => void;
}

export const PlayScreen: React.FC<PlayScreenProps> = ({ game, onHome }) => {
  const play = useBoardGames(state => currentPlay(state, game.id));
  return play ? <Table key={play.id} game={game} play={play} onHome={onHome} /> : null;
};

/**
 * Whether the board is still showing the last action, for games where that takes a while, with
 * the sounds that belong to it
 */
function useShowing(game: AnyGame, { seats, steps }: Play): boolean {
  const { sounds, vibrates } = useGameStore();
  const [shownSteps, setShownSteps] = useState(steps.length);
  const seenSteps = useRef(steps.length);
  useEffect(() => {
    const isNew = steps.length === seenSteps.current + 1;
    seenSteps.current = steps.length;
    const step = steps[steps.length - 1];
    if (!game.showingOf || !isNew || step.action === null) {
      setShownSteps(steps.length);
      return;
    }
    const isByHand = playsHere(seats[step.player]);
    const showing = game.showingOf(step.before, step.player, step.action, isByHand);
    const timers = showing.sounds.map(({ at, sound }) =>
      setTimeout(() => {
        if (sounds) playSound(sound);
        if (vibrates && sound === 'capture') Vibration.vibrate(25);
      }, at)
    );
    timers.push(setTimeout(() => setShownSteps(steps.length), showing.ms));
    return () => timers.forEach(clearTimeout);
    // Only a new step is news
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [steps]);
  return !!game.showingOf && steps.length > shownSteps;
}

/** One game from its start to its end; a new game gets a new table */
const Table: React.FC<PlayScreenProps & { play: Play }> = ({ game, play, onHome }) => {
  const { id: gameId, engine } = game;
  const isShowing = useShowing(game, play);
  const lastStep = play.steps[play.steps.length - 1];
  // Everything around the board waits until the board has shown what happened
  const shown = isShowing
    ? { ...play, state: lastStep.before, steps: play.steps.slice(0, -1) }
    : play;
  const { seats, state, steps } = shown;
  const { suggestion, act, rematch, playComputerTurn, undo, suggest, apart } = useBoardGames();
  const { sounds, vibrates, pace, introducedModeIds, markIntroduced } = useGameStore();
  const { area, onLayout } = useBoardArea();
  const [showRules, setShowRules] = useState(false);
  const [shownPlayer, setShownPlayer] = useState<number | null>(null);
  const [askRestart, setAskRestart] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [boardHint, setBoardHint] = useState<string | null>(null);
  const [watchesOn, setWatchesOn] = useState(false);
  const [showResult, setShowResult] = useState(false);
  /** Looking back at the finished game, instead of at its result */
  const [isReviewing, setIsReviewing] = useState(false);

  const result = engine.result(state);
  const isEnded = result !== null;
  const people = peopleIn(seats);
  const names = getPlayerNames(seats);
  const person = findPersonToAct(game, shown);
  const computer = findComputerToAct(game, shown);
  const isComputerTurn = computer !== null;
  const goesOn = isComputerTurn && steps[steps.length - 1]?.player === computer;
  const isApart = apart?.play.id === play.id;
  const room = useRoom({ players: seats, isApart, isEnded, onHome });
  const { goHome, heldUp } = room;
  const isHeldUp = heldUp !== null;
  // Other phones go on without whoever is out here
  const isOut = isApart
    ? people.every(player => engine.isOut(state, player))
    : areAllOut(game, shown);
  /** Knocked out, and not yet asked whether to watch the rest */
  const isAskingToWatch = isOut && !isApart && !isEnded && !watchesOn;
  const isIntroUp = steps.length === 0 && !introducedModeIds.includes(gameId);

  // With hidden things, only one of the people who share the phone looks at it at a time
  const isPassed = game.hasSecrets && people.length > 1;
  const [holder, setHolder] = useState<number | null>(isPassed ? null : people[0]);
  const isWaitingForPerson = isPassed && !isEnded && person !== null && person !== holder;
  const [isCovered, setIsCovered] = useState(isPassed);
  useEffect(() => {
    if (!isWaitingForPerson) {
      setIsCovered(false);
      return;
    }
    const timer = setTimeout(() => setIsCovered(true), holder === null ? 0 : COVER_DELAY_MS);
    return () => clearTimeout(timer);
  }, [isWaitingForPerson, holder]);

  const viewer = isPassed ? holder : person !== null ? person : people[0];

  // Give each computer move time to be seen; hurry once nobody is waiting to play
  useEffect(() => {
    if (!isComputerTurn || isShowing || isAskingToWatch) return;
    if (isIntroUp || isCovered || isHeldUp) return;
    const part = goesOn ? SAME_PLAYER_PART : 1;
    const pause = isOut && !isApart ? 300 : COMPUTER_PAUSE_MS[pace] * part;
    const timer = setTimeout(() => playComputerTurn(gameId), pause);
    return () => clearTimeout(timer);
  }, [
    state,
    isComputerTurn,
    isShowing,
    isAskingToWatch,
    isIntroUp,
    isCovered,
    isHeldUp,
    isApart,
    isOut,
    goesOn,
    pace,
    playComputerTurn,
    gameId,
  ]);

  // React to an action that was just played, not to one brought back by undo or continue
  const seenSteps = useRef(steps.length);
  useEffect(() => {
    const isNew = steps.length === seenSteps.current + 1;
    seenSteps.current = steps.length;
    setNotice(null);
    if (!isNew) return;

    const { player, action, before } = steps[steps.length - 1];
    // What others prepare in secret does not come to this phone
    const sound = action === null ? 'flip' : game.describeAction(before, player, action).sound;
    const gone = seats.flatMap((_, p) =>
      engine.isOut(state, p) && !engine.isOut(before, p) ? [`${names[p]}出局`] : []
    );
    if (gone.length > 0) setNotice(gone.join('，'));

    if (vibrates && isEnded) Vibration.vibrate(120);
    else if (vibrates && sound === 'capture' && !game.showingOf) Vibration.vibrate(25);
    if (!sounds) return;
    // What takes its time was heard while it was shown
    const timers = game.showingOf ? [] : [setTimeout(() => playSound(sound), LANDING_MS)];
    // A computer's win is no reason to cheer
    if (result && result.winner !== null && people.includes(result.winner)) {
      timers.push(setTimeout(() => playSound('win'), WIN_SOUND_DELAY_MS));
    }
    return () => timers.forEach(clearTimeout);
    // Only a new position is news
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  // Let the last move be seen before the result covers the board
  useEffect(() => {
    if (!isEnded) return;
    const timer = setTimeout(() => setShowResult(true), RESULT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [isEnded]);

  const dismissNotice = useCallback(() => setNotice(null), []);
  const again = () => rematch(gameId);

  if (isEnded && isReviewing) {
    return (
      <PlayReplay
        game={game}
        play={play}
        firstStep={steps.length}
        buttons={[
          { icon: 'home', label: '選單', onPress: goHome },
          ...(isApart ? [] : [{ icon: 'restart' as const, label: '再玩', onPress: again }]),
        ]}
      />
    );
  }

  // Everything lies open once it is over
  const view = isEnded ? state : engine.viewFor(state, viewer);
  const toAct = engine.playersToAct(state);
  // While everybody prepares, only the person who looks at the phone stands out
  const acting = toAct.length > 1 && person !== null ? [person] : toAct;
  const isAsking = isApart && apart.isAsking;
  const canAct =
    person !== null &&
    person === viewer &&
    !isShowing &&
    !isWaitingForPerson &&
    !isHeldUp &&
    !isAsking;
  const canUndo = !isApart && !isShowing && findUndoStep(game, play) >= 0;
  const hasPlayed = steps.some(({ player }) => people.includes(player));

  const recent = findRecent(game, shown);
  const describe = (step: (typeof steps)[number]) =>
    game.describeAction(step.before, step.player, step.action).text;
  const others = recent
    .filter(({ player }) => player !== viewer)
    .map(step => `${names[step.player]}${describe(step)}`)
    .reverse()
    .join('　');
  const outTitle = people.length === 1 ? '你出局了' : '玩家都出局了';
  const own = canAct && boardHint;
  const hint = isEnded
    ? '結束'
    : heldUp
      ? heldUp
      : isOut
        ? outTitle
        : isShowing
          ? ''
          : !canAct
            ? // Boards also say what just changed, such as a side that was skipped
              (boardHint ??
              (isComputerTurn ? '電腦在想…' : isApart && !isAsking ? '對手在想…' : ''))
            : suggestion
              ? game.describeAction(view, person, suggestion).text
              : own || others;
  const turn = person !== null ? names[person] : null;
  // In words too wherever there is room; two other players' actions fill the line
  const hasRoomForTurn = canAct && !suggestion && !own && !others.includes('　');
  const color = person !== null ? game.describePlayer(view, person).color : null;
  const spoken = [
    others,
    turn && `輪到${turn}${color ? `（${factionName(color)}）` : ''}`,
    hint === others ? null : hint,
  ]
    .filter(Boolean)
    .join('。');

  return (
    <View style={gameStyles.screen}>
      <View style={gameStyles.header}>
        <IconButton icon="home" label="選單" onPress={goHome} onName={setNotice} />
        {!isApart && (
          <IconButton
            icon="restart"
            label={isEnded ? '再玩' : '重來'}
            onPress={isEnded || isOut || steps.length === 0 ? again : () => setAskRestart(true)}
            onName={setNotice}
          />
        )}
        <View style={gameStyles.spacer} />
        {!isApart && (
          <>
            <IconButton
              icon="undo"
              label="悔棋"
              disabled={!canUndo}
              onPress={() => undo(gameId)}
              onDisabledPress={
                !canUndo && !isShowing && !isEnded && !isOut && hasPlayed
                  ? () => setNotice('結果出來了，不能悔棋')
                  : undefined
              }
              onName={setNotice}
            />
            <IconButton
              icon="bulb"
              label="提示"
              disabled={!canAct}
              onPress={() => suggest(gameId)}
              onName={setNotice}
            />
          </>
        )}
        <IconButton
          icon="help"
          label="玩法"
          onPress={() => setShowRules(true)}
          onName={setNotice}
        />
      </View>

      {isCovered && person !== null ? (
        <PassPhone
          name={names[person]}
          color={game.describePlayer(engine.viewFor(state, null), person).color}
          onTake={() => setHolder(person)}
        />
      ) : (
        <>
          <PlayerCards players={cardsOf(game, view, names, acting, setShownPlayer)} />
          <StatusLine
            lead={hasRoomForTurn ? `輪到${turn}` : undefined}
            text={hint}
            spoken={spoken}
          />
          <View testID="board-area" style={gameStyles.boardArea} onLayout={onLayout}>
            <game.Board
              {...area}
              state={isShowing ? engine.viewFor(play.state, viewer) : view}
              player={canAct ? person : null}
              viewer={isPassed ? holder : people[0]}
              recent={recent}
              suggestion={canAct ? suggestion : null}
              onAction={action => person !== null && act(gameId, person, action)}
              onHint={setBoardHint}
            />
          </View>
        </>
      )}

      {notice && !isAskingToWatch && !isEnded && (
        <Toast message={notice} onDismiss={dismissNotice} />
      )}
      {isAskingToWatch && (
        <KnockedOutDialog
          title={outTitle}
          onRematch={again}
          onWatch={() => setWatchesOn(true)}
          onHome={onHome}
        />
      )}
      {isIntroUp && (
        <GameRulesDialog
          game={game}
          playerCount={seats.length}
          variant={game.variantOf?.(state)}
          closeLabel="開始玩"
          onClose={() => markIntroduced(gameId)}
        />
      )}
      {room.dialog}
      {askRestart && <RestartDialog onConfirm={again} onCancel={() => setAskRestart(false)} />}
      {shownPlayer !== null && (
        <PlayDetail
          game={game}
          state={view}
          player={shownPlayer}
          name={names[shownPlayer]}
          onClose={() => setShownPlayer(null)}
        />
      )}
      {showRules && (
        <GameRulesDialog
          game={game}
          playerCount={seats.length}
          variant={game.variantOf?.(state)}
          onClose={() => setShowRules(false)}
        />
      )}
      {showResult && (
        <PlayResultDialog
          game={game}
          state={state}
          playerNames={names}
          onRematch={isApart ? room.again : again}
          isWaiting={isApart && room.isWaiting}
          onHome={goHome}
          onViewBoard={() => setIsReviewing(true)}
        />
      )}
    </View>
  );
};
