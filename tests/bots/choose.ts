import type { OpenTurn } from '../../src/bots/format';

/** Takes when it can, and turns pieces over before walking about */
export function choose({ moves }: OpenTurn): number {
  const good = moves.filter(move => move.takes);
  const flips = moves.filter(move => move.flip !== undefined);
  const choices = good.length > 0 ? good : flips.length > 0 ? flips : moves;
  return choices[Math.floor(Math.random() * choices.length)].id;
}
