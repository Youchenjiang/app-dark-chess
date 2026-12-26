import { State, engine } from '../../../src/games/da-ma/engine';
import { HOME } from '../../../src/games/da-ma/path';

/** Horses by player, such as [[0, 0, 5, 5], …]: where each one stands */
export function put(stands: number[][], changes: Partial<State> = {}): State {
  const horses = stands.map(places => {
    const counts = Array<number>(HOME + 1).fill(0);
    places.forEach(place => counts[place]++);
    return counts;
  });
  return { ...engine.start(stands.length, () => 0), horses, ...changes };
}
