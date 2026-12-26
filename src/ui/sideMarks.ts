/**
 * Marks on the pieces for people who cannot tell the colours apart: a pattern or a shape per side.
 * Off unless asked for in the settings, because everybody else looks for a meaning in them.
 */

import { createContext, useContext } from 'react';

export const SideMarksContext = createContext(false);
export const useSideMarks = (): boolean => useContext(SideMarksContext);
