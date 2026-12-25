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
import { COLORS } from './src/ui/theme';

export default function App() {
  const restore = useGameStore(state => state.restore);
  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    // Wait, so the menu does not jump when the saved game turns up
    restore().finally(() => setIsReady(true));
  }, [restore]);

  // Android back button: leave the board first, then the app
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!isPlaying) return false;
      setIsPlaying(false);
      return true;
    });
    return () => subscription.remove();
  }, [isPlaying]);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      {!isReady ? null : isPlaying ? (
        <GameScreen onHome={() => setIsPlaying(false)} />
      ) : (
        <HomeScreen onPlay={() => setIsPlaying(true)} />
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
