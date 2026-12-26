/**
 * The pieces: their names, how many there are, and who beats whom
 */

import { ARMY_SIZE, isBaseSlot, slotRow } from './map';

/**
 * 1 to 9 are the ranks as they are called in Taiwan: 1 is 司令, 9 is 工兵.
 * B is 炸彈, M is 地雷, F is 軍旗, and ? is a piece the viewer does not know.
 */
export const KINDS = '123456789BMF';
export const UNKNOWN = '?';
export const COMMANDER = '1';
export const SAPPER = '9';
export const BOMB = 'B';
export const MINE = 'M';
export const FLAG = 'F';

export const KIND_COUNTS = [1, 1, 2, 2, 2, 2, 3, 3, 3, 2, 3, 1];

export const KIND_NAMES: Record<string, string> = {
  '1': '司令',
  '2': '軍長',
  '3': '師長',
  '4': '旅長',
  '5': '團長',
  '6': '營長',
  '7': '連長',
  '8': '排長',
  '9': '工兵',
  B: '炸彈',
  M: '地雷',
  F: '軍旗',
};

/** Mines and flags stay where they are set up */
export const canMove = (kind: string) => kind !== MINE && kind !== FLAG;

/** What is left after a clash: the attacker, the defender, or nobody */
export type Outcome = 'attacker' | 'defender' | 'none';

export function clash(attacker: string, defender: string): Outcome {
  if (attacker === BOMB || defender === BOMB) return 'none';
  if (defender === FLAG) return 'attacker';
  if (defender === MINE) return attacker === SAPPER ? 'attacker' : 'defender';
  if (attacker === defender) return 'none';
  return attacker < defender ? 'attacker' : 'defender';
}

/** May this kind start in this place? */
export function canStartAt(kind: string, slot: number): boolean {
  if (kind === FLAG) return isBaseSlot(slot);
  if (kind === MINE) return slotRow(slot) >= 4;
  if (kind === BOMB) return slotRow(slot) > 0;
  return true;
}

/** A complete army, each piece in a place it may start */
export function isLayoutLegal(layout: string): boolean {
  return (
    layout.length === ARMY_SIZE &&
    [...layout].every((kind, slot) => canStartAt(kind, slot)) &&
    [...KINDS].every((kind, i) => layout.split(kind).length - 1 === KIND_COUNTS[i])
  );
}
