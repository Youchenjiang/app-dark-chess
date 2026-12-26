/**
 * The app in a browser: the same screens, plus what a browser does differently from a phone.
 * Bundled in place of App.tsx for the web only.
 */

import { installBackButton } from './src/web/backButton';
import { installKeyboard } from './src/web/keyboard';
// With its ending, or it would mean this file
// @ts-expect-error TypeScript only allows the ending with a setting the app does not need
import App from './App.tsx';

installBackButton();
installKeyboard();

export default App;
