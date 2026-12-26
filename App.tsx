import React, { useEffect, useState } from 'react';
import {
  BackHandler,
  Platform,
  SafeAreaView,
  StatusBar as NativeStatusBar,
  StyleSheet,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useGameStore } from './src/store/gameStore';
import { useOnlineStore } from './src/store/onlineStore';
import { Replay } from './src/components/Replay';
import type { ReplayGame } from './src/store/pastGames';
import { GameScreen } from './src/screens/GameScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { OnlineScreen } from './src/screens/OnlineScreen';
import { PastGamesScreen } from './src/screens/PastGamesScreen';
import { SetupScreen } from './src/screens/SetupScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { prepareSounds } from './src/ui/sounds';
import { COLORS } from './src/ui/theme';

type Screen = 'home' | 'game' | 'online' | 'setup' | 'past-games' | 'replay' | 'settings';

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

  const leaveOnline = () => {
    useOnlineStore.getState().leave();
    goHome();
  };

  // Android back button: go back one screen first, then leave the app
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (screen === 'home') return false;
      // The game asks first, so that a slip does not end it for the others
      if (screen === 'game' && useGameStore.getState().isApart) return false;
      if (screen === 'online') useOnlineStore.getState().leave();
      setScreen(screen === 'replay' ? 'past-games' : 'home');
      return true;
    });
    return () => subscription.remove();
  }, [screen]);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      {!isReady ? null : screen === 'game' ? (
        <GameScreen onHome={goHome} />
      ) : screen === 'online' ? (
        <OnlineScreen onHome={leaveOnline} />
      ) : screen === 'setup' ? (
        <SetupScreen onHome={goHome} />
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
          onPlay={() => setScreen('game')}
          onOnline={() => setScreen('online')}
          onSetup={() => setScreen('setup')}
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
