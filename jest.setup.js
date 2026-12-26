// Jest setup file
// Add any global test setup here

// Mock AsyncStorage for tests
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    setItem: jest.fn(() => Promise.resolve()),
    getItem: jest.fn(() => Promise.resolve(null)),
    removeItem: jest.fn(() => Promise.resolve()),
    clear: jest.fn(() => Promise.resolve()),
    getAllKeys: jest.fn(() => Promise.resolve([])),
    multiGet: jest.fn(() => Promise.resolve([])),
    multiSet: jest.fn(() => Promise.resolve()),
    multiRemove: jest.fn(() => Promise.resolve()),
  },
}));

// Sounds are not played in tests; each one is recorded on the sound it was asked of
jest.mock('expo-av', () => ({
  Audio: {
    setAudioModeAsync: jest.fn(() => Promise.resolve()),
    Sound: {
      createAsync: jest.fn(() =>
        Promise.resolve({ sound: { replayAsync: jest.fn(() => Promise.resolve()) } })
      ),
    },
  },
  InterruptionModeAndroid: { DuckOthers: 2 },
  InterruptionModeIOS: { MixWithOthers: 0 },
}));

// Node has the same socket functions as the phone; every phone in a test is at this address
jest.mock('react-native-tcp-socket', () => require('net'));
jest.mock('expo-network', () => ({
  getIpAddressAsync: jest.fn(() => Promise.resolve('127.0.0.1')),
}));
jest.mock('expo-keep-awake', () => ({ useKeepAwake: jest.fn() }));

// React Native's own mock answers this with nothing at all
jest
  .spyOn(require('react-native').AccessibilityInfo, 'isReduceMotionEnabled')
  .mockImplementation(() => Promise.resolve(false));
