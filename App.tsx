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
import { Replay } from './src/components/Replay';
import { PlayReplay } from './src/components/PlayReplay';
import type { ReplayGame } from './src/store/pastGames';
import type { Play } from './src/store/play';
import { GameScreen } from './src/screens/GameScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { PastGamesScreen } from './src/screens/PastGamesScreen';
import { PlayScreen } from './src/screens/PlayScreen';
import { PlayTableScreen } from './src/screens/PlayTableScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { TableScreen } from './src/screens/TableScreen';
import { prepareSounds } from './src/ui/sounds';
import { DARK_CHESS } from './src/ui/games';
import { COLORS } from './src/ui/theme';

type Screen = 'home' | 'table' | 'game' | 'past-games' | 'replay' | 'settings';

export default function App() {
  const restore = useGameStore(state => state.restore);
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

  // Android back button: go back one screen first, then leave the app
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (screen === 'home') return false;
      setScreen(screen === 'replay' ? 'past-games' : 'home');
      return true;
    });
    return () => subscription.remove();
  }, [screen]);

  return (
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
          <PlayTableScreen game={game} onHome={goHome} onPlay={() => play(gameId)} />
        ) : (
          <TableScreen onHome={goHome} onPlay={() => play(gameId)} />
        )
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
          onPastGames={() => setScreen('past-games')}
          onSettings={() => setScreen('settings')}
        />
      )}
    </SafeAreaView>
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
