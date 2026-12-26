import React, { useEffect, useState } from 'react';
import {
  BackHandler,
  Platform,
  SafeAreaView,
  StatusBar as NativeStatusBar,
  StyleSheet,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { modeFor, useGameStore } from './src/store/gameStore';
import { useOnlineStore } from './src/store/onlineStore';
import { Replay } from './src/components/Replay';
import type { ReplayGame } from './src/store/pastGames';
import { GameScreen } from './src/screens/GameScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { JoinScreen } from './src/screens/JoinScreen';
import { PastGamesScreen } from './src/screens/PastGamesScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { TableScreen } from './src/screens/TableScreen';
import { WaitingScreen } from './src/screens/WaitingScreen';
import { prepareSounds } from './src/ui/sounds';
import { COLORS } from './src/ui/theme';

type Screen = 'home' | 'table' | 'waiting' | 'join' | 'game' | 'past-games' | 'replay' | 'settings';

/** Where the way back leads, unless it is home */
const BACK: Partial<Record<Screen, Screen>> = { replay: 'past-games', waiting: 'table' };

export default function App() {
  const restore = useGameStore(state => state.restore);
  const [isReady, setIsReady] = useState(false);
  const [screen, setScreen] = useState<Screen>('home');
  /** Past game being played back */
  const [replayed, setReplayed] = useState<ReplayGame | null>(null);
  const goHome = () => setScreen('home');

  useEffect(() => {
    // Wait, so the menu does not jump when the saved game turns up
    restore().finally(() => setIsReady(true));
    prepareSounds();
  }, [restore]);

  // Everybody is there: from the room to the board
  const isPlayingOnline = useOnlineStore(state => state.stage === 'playing');
  useEffect(() => {
    if (isPlayingOnline) setScreen('game');
  }, [isPlayingOnline]);
  const openRoom = () => {
    const { others } = useGameStore.getState();
    useOnlineStore.getState().open(modeFor(others));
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
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      {!isReady ? null : screen === 'game' ? (
        <GameScreen onHome={goHome} />
      ) : screen === 'table' ? (
        <TableScreen onHome={goHome} onPlay={() => setScreen('game')} onWait={openRoom} />
      ) : screen === 'waiting' ? (
        <WaitingScreen onBack={() => leaveRoom('table')} onRetry={openRoom} />
      ) : screen === 'join' ? (
        <JoinScreen onBack={() => leaveRoom('home')} />
      ) : screen === 'past-games' ? (
        <PastGamesScreen
          onHome={goHome}
          onOpen={game => {
            setReplayed(game);
            setScreen('replay');
          }}
        />
      ) : screen === 'replay' && replayed ? (
        <Replay
          game={replayed}
          firstStep={0}
          autoPlays
          buttons={[{ icon: 'close', label: '關閉', onPress: () => setScreen('past-games') }]}
        />
      ) : screen === 'settings' ? (
        <SettingsScreen onHome={goHome} />
      ) : (
        <HomeScreen
          onContinue={() => setScreen('game')}
          onOpen={() => setScreen('table')}
          onJoin={() => setScreen('join')}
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
