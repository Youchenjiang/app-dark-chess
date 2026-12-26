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
import { GameScreen } from './src/screens/GameScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { SetupScreen } from './src/screens/SetupScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { prepareSounds } from './src/ui/sounds';
import { COLORS } from './src/ui/theme';

export default function App() {
  const restore = useGameStore(state => state.restore);
  const [isReady, setIsReady] = useState(false);
  const [screen, setScreen] = useState<'home' | 'game' | 'setup' | 'settings'>('home');
  const goHome = () => setScreen('home');

  useEffect(() => {
    // Wait, so the menu does not jump when the saved game turns up
    restore().finally(() => setIsReady(true));
    prepareSounds();
  }, [restore]);

  // Android back button: go back to the menu first, then leave the app
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (screen === 'home') return false;
      setScreen('home');
      return true;
    });
    return () => subscription.remove();
  }, [screen]);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      {!isReady ? null : screen === 'game' ? (
        <GameScreen onHome={goHome} />
      ) : screen === 'setup' ? (
        <SetupScreen onHome={goHome} />
      ) : screen === 'settings' ? (
        <SettingsScreen onHome={goHome} />
      ) : (
        <HomeScreen
          onPlay={() => setScreen('game')}
          onSetup={() => setScreen('setup')}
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
