import React, { useEffect, useState } from 'react';
import {
  BackHandler,
  Platform,
  SafeAreaView,
  StatusBar as NativeStatusBar,
  StyleSheet,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { findGame } from './src/games';
import { useBoardGames } from './src/store/boardGames';
import { useGameStore } from './src/store/gameStore';
import { useOnlineStore } from './src/store/onlineStore';
import { Replay } from './src/components/Replay';
import { PlayReplay } from './src/components/PlayReplay';
import type { ReplayGame } from './src/store/pastGames';
import { Play, seatsAtTable } from './src/store/play';
import { playersAt } from './src/store/seats';
import { GameScreen } from './src/screens/GameScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { JoinScreen } from './src/screens/JoinScreen';
import { PastGamesScreen } from './src/screens/PastGamesScreen';
import { PlayScreen } from './src/screens/PlayScreen';
import { PlayTableScreen } from './src/screens/PlayTableScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { TableScreen } from './src/screens/TableScreen';
import { WaitingScreen } from './src/screens/WaitingScreen';
import { prepareSounds } from './src/ui/sounds';
import { SideMarksContext } from './src/ui/sideMarks';
import { DARK_CHESS } from './src/ui/games';
import { COLORS } from './src/ui/theme';

type Screen = 'home' | 'table' | 'waiting' | 'join' | 'game' | 'past-games' | 'replay' | 'settings';

/** Where the way back leads, unless it is home */
const BACK: Partial<Record<Screen, Screen>> = { replay: 'past-games', waiting: 'table' };

export default function App() {
  const restore = useGameStore(state => state.restore);
  const marksSides = useGameStore(state => state.marksSides);
  const [isReady, setIsReady] = useState(false);
  const restoreGames = useBoardGames(state => state.restore);
  const setLastGame = useBoardGames(state => state.setLastGame);
  const [screen, setScreen] = useState<Screen>('home');
  /** Game on the table or the board */
  const [gameId, setGameId] = useState(DARK_CHESS);
  /** Undefined for dark chess, which has screens of its own */
  const game = findGame(gameId);
  /** Past game being played back */
  const [replayed, setReplayed] = useState<ReplayGame | Play | null>(null);
  const goHome = () => setScreen('home');

  useEffect(() => {
    // Wait, so the menu does not jump when the saved game turns up
    Promise.all([restore(), restoreGames()]).finally(() => setIsReady(true));
    prepareSounds();
  }, [restore, restoreGames]);

  const play = (id: string) => {
    setGameId(id);
    setLastGame(id);
    setScreen('game');
  };
  const openReplay = (past: ReplayGame | Play) => {
    setReplayed(past);
    setScreen('replay');
  };
  const replay = {
    firstStep: 0,
    autoPlays: true,
    buttons: [{ icon: 'close' as const, label: '關閉', onPress: () => setScreen('past-games') }],
  };
  const replayedGame = replayed && 'gameId' in replayed ? findGame(replayed.gameId) : undefined;

  // Everybody is there: from the room to the board
  const isPlayingOnline = useOnlineStore(state => state.stage === 'playing');
  const onlineGameId = useOnlineStore(state => state.gameId);
  useEffect(() => {
    if (!isPlayingOnline || onlineGameId === null) return;
    setGameId(onlineGameId);
    setLastGame(onlineGameId);
    setScreen('game');
  }, [isPlayingOnline, onlineGameId, setLastGame]);
  const openRoom = () => {
    const others = game
      ? seatsAtTable(game, useBoardGames.getState().others[game.id])
      : useGameStore.getState().others;
    useOnlineStore.getState().open(gameId, playersAt(others));
    setScreen('waiting');
  };
  const leaveRoom = (to: Screen) => {
    useOnlineStore.getState().leave();
    setScreen(to);
  };

  // Android back button: go back one screen first, then leave the app
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (screen === 'home') return false;
      if (screen === 'waiting' || screen === 'join') useOnlineStore.getState().leave();
      setScreen(BACK[screen] ?? 'home');
      return true;
    });
    return () => subscription.remove();
  }, [screen]);

  return (
    <SideMarksContext.Provider value={marksSides}>
      <SafeAreaView style={styles.container}>
        <StatusBar style="dark" />
        {!isReady ? null : screen === 'game' ? (
          game ? (
            <PlayScreen game={game} onHome={goHome} />
          ) : (
            <GameScreen onHome={goHome} />
          )
        ) : screen === 'table' ? (
          game ? (
            <PlayTableScreen
              game={game}
              onHome={goHome}
              onPlay={() => play(gameId)}
              onWait={openRoom}
            />
          ) : (
            <TableScreen onHome={goHome} onPlay={() => play(gameId)} onWait={openRoom} />
          )
        ) : screen === 'waiting' ? (
          <WaitingScreen onBack={() => leaveRoom('table')} onRetry={openRoom} />
        ) : screen === 'join' ? (
          <JoinScreen onBack={() => leaveRoom('home')} />
        ) : screen === 'past-games' ? (
          <PastGamesScreen onHome={goHome} onOpen={openReplay} onOpenPlay={openReplay} />
        ) : screen === 'replay' && replayed ? (
          'gameId' in replayed ? (
            replayedGame && <PlayReplay game={replayedGame} play={replayed} {...replay} />
          ) : (
            <Replay game={replayed} {...replay} />
          )
        ) : screen === 'settings' ? (
          <SettingsScreen onHome={goHome} />
        ) : (
          <HomeScreen
            onContinue={play}
            onOpen={id => {
              setGameId(id);
              setScreen('table');
            }}
            onJoin={() => setScreen('join')}
            onPastGames={() => setScreen('past-games')}
            onSettings={() => setScreen('settings')}
          />
        )}
      </SafeAreaView>
    </SideMarksContext.Provider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    // SafeAreaView only covers iOS; Android draws the app under its status bar
    paddingTop: Platform.OS === 'android' ? NativeStatusBar.currentHeight : 0,
  },
});
