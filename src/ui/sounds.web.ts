/// <reference lib="dom" />
/**
 * Sound effects in a browser, which keeps a page silent until the first press. Safari asks that
 * for every sound element on its own, so all sounds go through one audio context instead.
 */

import { Asset } from 'expo-asset';
import type { SoundName } from './sounds';

const FILES: Record<SoundName, number> = {
  flip: require('../../assets/sounds/flip.wav'),
  move: require('../../assets/sounds/move.wav'),
  capture: require('../../assets/sounds/capture.wav'),
  win: require('../../assets/sounds/win.wav'),
};

let context: AudioContext | null = null;
const sounds: Partial<Record<SoundName, AudioBuffer>> = {};

async function load(audio: AudioContext, name: SoundName): Promise<void> {
  const file = await fetch(Asset.fromModule(FILES[name]).uri);
  sounds[name] = await audio.decodeAudioData(await file.arrayBuffer());
}

function wake(): void {
  if (typeof AudioContext === 'undefined') return;
  if (!context) {
    const audio = new AudioContext();
    context = audio;
    (Object.keys(FILES) as SoundName[]).forEach(name =>
      load(audio, name).catch(error => console.warn('Could not load a sound', error))
    );
  }
  // Also after a call or another app has silenced the page
  if (context.state !== 'running') context.resume().catch(() => undefined);
}

/** Nothing is loaded before the first press */
export function prepareSounds(): Promise<unknown> {
  for (const press of ['pointerup', 'touchend', 'keydown']) {
    window.addEventListener(press, wake, { capture: true, passive: true });
  }
  return Promise.resolve();
}

/** The game goes on without sound if the browser cannot play it */
export async function playSound(name: SoundName): Promise<void> {
  const sound = sounds[name];
  // Skipped rather than kept for later, when nobody would know what it was for
  if (!sound || context?.state !== 'running') return;
  const source = context.createBufferSource();
  source.buffer = sound;
  source.connect(context.destination);
  source.start();
}
