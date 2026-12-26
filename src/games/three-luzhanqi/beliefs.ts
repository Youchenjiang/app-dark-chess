/**
 * What a careful player can tell about the pieces it cannot see: from where they were set up, from
 * whether they have moved, and from how every clash so far ended
 */

import { ArmyState, homeOf, isPreparing, sideOf, slotOf } from './engine';
import { ARMY_SIZE, NODES, SIDES } from './map';
import { FLAG, KINDS, KIND_COUNTS, Outcome, UNKNOWN, canMove, canStartAt, clash } from './pieces';

const KIND_TOTAL = KINDS.length;
const ALL_KINDS = Array.from({ length: KIND_TOTAL }, (_, kind) => kind);
/** Sets of kinds are kept as bits, bit 0 being 司令 */
const bitsOf = (isIn: (kind: string) => boolean) =>
  ALL_KINDS.reduce((bits, kind) => (isIn(KINDS[kind]) ? bits | (1 << kind) : bits), 0);

const MOVING = bitsOf(canMove);
const FLAG_BIT = bitsOf(kind => kind === FLAG);
const COMMANDER_BIT = 1;
const START_BITS = Array.from({ length: ARMY_SIZE }, (_, slot) =>
  bitsOf(kind => canStartAt(kind, slot))
);

const OUTCOMES: Outcome[] = ['attacker', 'defender', 'none'];
/** For an outcome and one side's kind, the kinds the other side can have been */
const partners = (isAttacker: boolean) =>
  OUTCOMES.map(outcome =>
    ALL_KINDS.map(own =>
      bitsOf(other =>
        isAttacker
          ? canMove(KINDS[own]) && clash(KINDS[own], other) === outcome
          : canMove(other) && clash(other, KINDS[own]) === outcome
      )
    )
  );
const DEFENDERS_FOR = partners(true);
const ATTACKERS_FOR = partners(false);

const joined = (bits: number, table: number[]) =>
  ALL_KINDS.reduce((sum, kind) => (bits & (1 << kind) ? sum | table[kind] : sum), 0);

/** Chance of each kind, for every piece: chances[piece][kind], in the order of KINDS */
export type Chances = number[][];

const ROUNDS = 8;

/** Spread the kinds of one army over its pieces so that both rows and totals add up */
function spread(options: number[]): number[][] {
  const chances = options.map(bits =>
    ALL_KINDS.map(kind => (bits & (1 << kind) ? KIND_COUNTS[kind] : 0))
  );
  for (let round = 0; round < ROUNDS; round++) {
    for (const kind of ALL_KINDS) {
      let sum = 0;
      for (const row of chances) sum += row[kind];
      const factor = sum > 0 ? KIND_COUNTS[kind] / sum : 0;
      for (const row of chances) row[kind] *= factor;
    }
    for (const row of chances) {
      const sum = row.reduce((a, b) => a + b, 0) || 1;
      for (const kind of ALL_KINDS) row[kind] /= sum;
    }
  }
  return chances;
}

/**
 * `remembers` is false for a player that only looks at the board as it is now and forgets how the
 * clashes went
 */
export function readChances(view: ArmyState, remembers = true): Chances {
  const options = Array.from({ length: SIDES * ARMY_SIZE }, (_, piece) => {
    const kind = isPreparing(view) ? UNKNOWN : view.armies[sideOf(piece)][slotOf(piece)];
    return kind === UNKNOWN ? START_BITS[slotOf(piece)] : 1 << KINDS.indexOf(kind);
  });

  const isOnBoard = Array.from({ length: SIDES * ARMY_SIZE }, () => false);
  for (let node = 0; node < NODES; node++) {
    const piece = view.board[node];
    if (piece < 0) continue;
    isOnBoard[piece] = true;
    if (homeOf(piece) !== node) options[piece] &= MOVING;
  }

  options.forEach((bits, piece) => {
    const isShown = (bits & (COMMANDER_BIT | FLAG_BIT)) === bits;
    if (isOnBoard[piece] || isShown || view.out[sideOf(piece)]) return;
    // A lost flag would have ended this side, and a lost commander would have shown its flag
    options[piece] = bits & ~FLAG_BIT & ~COMMANDER_BIT;
  });

  if (remembers) {
    // Twice, because what one clash tells can sharpen an earlier one
    for (let pass = 0; pass < 2; pass++) {
      for (const [attacker, defender, outcome] of view.clashes) {
        const row = OUTCOMES.indexOf(outcome);
        options[defender] &= joined(options[attacker], DEFENDERS_FOR[row]);
        options[attacker] &= joined(options[defender], ATTACKERS_FOR[row]);
      }
    }
  }

  // What is known for certain stays, also in an imagined world where the clashes do not add up
  options.forEach((bits, piece) => {
    const kind = isPreparing(view) ? UNKNOWN : view.armies[sideOf(piece)][slotOf(piece)];
    if (kind !== UNKNOWN) options[piece] = 1 << KINDS.indexOf(kind);
    else if (bits === 0) options[piece] = START_BITS[slotOf(piece)];
  });

  return Array.from({ length: SIDES }, (_, side) =>
    spread(options.slice(side * ARMY_SIZE, (side + 1) * ARMY_SIZE))
  ).flat();
}

const SAMPLE_TRIES = 6;

/** Armies that could be the real ones, drawn by those chances */
export function sampleArmies(chances: Chances, random: () => number): string[] {
  return Array.from({ length: SIDES }, (_, side) => {
    const rows = chances.slice(side * ARMY_SIZE, (side + 1) * ARMY_SIZE);
    // The pieces with the fewest options first, so that they are not left without any
    const order = rows
      .map((row, slot) => ({ slot, options: row.filter(chance => chance > 0).length }))
      .sort((a, b) => a.options - b.options)
      .map(({ slot }) => slot);
    let army: string[] = [];
    for (let attempt = 0; attempt < SAMPLE_TRIES; attempt++) {
      const left = [...KIND_COUNTS];
      army = [];
      const isComplete = order.every(slot => {
        const weights = rows[slot].map((chance, kind) => (left[kind] > 0 ? chance : 0));
        let point = random() * weights.reduce((a, b) => a + b, 0);
        const kind = weights.findIndex(weight => weight > 0 && (point -= weight) <= 0);
        // Nothing fits any more: name its likeliest kind anyway, and start again if there is time
        army[slot] = KINDS[kind >= 0 ? kind : rows[slot].indexOf(Math.max(...rows[slot]))];
        if (kind >= 0) left[kind]--;
        return kind >= 0 || attempt === SAMPLE_TRIES - 1;
      });
      if (isComplete) break;
    }
    return army.join('');
  });
}
