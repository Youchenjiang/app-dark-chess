/**
 * Writing to the phone in the background
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

/** Null removes the key. The game goes on if the phone cannot store it. */
export function remember(key: string, value: string | null): void {
  const write = value === null ? AsyncStorage.removeItem(key) : AsyncStorage.setItem(key, value);
  write.catch(error => console.warn('Could not save', key, error));
}

export async function recall(key: string): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(key);
  } catch (error) {
    console.warn('Could not read', key, error);
    return null;
  }
}
