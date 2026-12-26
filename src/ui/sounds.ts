/**
 * Sound effects, made for this app by a small program
 */

import { Audio, InterruptionModeAndroid, InterruptionModeIOS } from 'expo-av';

const FILES = {
  flip: require('../../assets/sounds/flip.wav'),
  move: require('../../assets/sounds/move.wav'),
  capture: require('../../assets/sounds/capture.wav'),
  win: require('../../assets/sounds/win.wav'),
};
export type SoundName = keyof typeof FILES;

let loading: Promise<Record<SoundName, Audio.Sound>> | null = null;

async function load(): Promise<Record<SoundName, Audio.Sound>> {
  // Mix with music the person has on, and stay quiet when the phone is on silent
  await Audio.setAudioModeAsync({
    playsInSilentModeIOS: false,
    interruptionModeIOS: InterruptionModeIOS.MixWithOthers,
    interruptionModeAndroid: InterruptionModeAndroid.DuckOthers,
    shouldDuckAndroid: true,
  });
  const names = Object.keys(FILES) as SoundName[];
  const sounds = await Promise.all(
    names.map(async name => (await Audio.Sound.createAsync(FILES[name])).sound)
  );
  return Object.fromEntries(names.map((name, i) => [name, sounds[i]])) as Record<
    SoundName,
    Audio.Sound
  >;
}

/** Load ahead, so the first sound is not late */
export function prepareSounds(): Promise<unknown> {
  loading ??= load();
  return loading.catch(error => console.warn('Could not load the sounds', error));
}

/** The game goes on without sound if the phone cannot play it */
export async function playSound(name: SoundName): Promise<void> {
  try {
    loading ??= load();
    await (await loading)[name].replayAsync();
  } catch (error) {
    console.warn('Could not play a sound', error);
  }
}
