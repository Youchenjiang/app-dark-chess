/**
 * KeepAwake - While this is shown, the screen stays on. A phone that falls asleep loses the others.
 */

import { useKeepAwake } from 'expo-keep-awake';

export const KeepAwake = () => {
  useKeepAwake();
  return null;
};
