/**
 * Whether somebody asked their phone for less motion
 */

import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

export function useCalmScreen(): boolean {
  const [isCalm, setIsCalm] = useState(false);
  useEffect(() => {
    let isOn = true;
    AccessibilityInfo.isReduceMotionEnabled().then(
      value => {
        if (isOn) setIsCalm(value);
      },
      () => {} // Unknown is no wish for less
    );
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setIsCalm);
    return () => {
      isOn = false;
      listener?.remove();
    };
  }, []);
  return isCalm;
}
