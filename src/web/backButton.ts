/// <reference lib="dom" />
/**
 * The browser's back button does what Android's does: close the dialog, else go back a screen,
 * and only leave from the home screen. Without this one press would leave the game.
 */

import { BackHandler } from 'react-native';

type Handler = () => boolean | null | undefined;

/** Marks the extra step in the browser's history that a press on back uses up */
const GUARD = 'tricrown-screen';

/** Dialogs already close on Escape */
function closeDialog(): boolean {
  if (!document.querySelector('[aria-modal="true"]')) return false;
  document.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape' }));
  return true;
}

export function installBackButton(): void {
  const handlers: Handler[] = [];
  Object.assign(BackHandler, {
    addEventListener: (_event: string, handler: Handler) => {
      handlers.push(handler);
      return { remove: () => handlers.splice(handlers.indexOf(handler), 1) };
    },
  });

  const guard = () => {
    if (window.history.state !== GUARD) window.history.pushState(GUARD, '');
  };
  guard();
  // Back on the page after all: guard it again
  window.addEventListener('pointerdown', guard, true);
  window.addEventListener('popstate', () => {
    if (window.history.state === GUARD) return;
    // The latest one first, as on Android
    if (closeDialog() || [...handlers].reverse().some(handler => handler())) guard();
    else window.history.back();
  });
}
