/**
 * Everything the app asks of a game
 */

import game from '../../../src/games/three-xiangqi';
import { checkGame } from '../checkGame';

describe('象棋', () => checkGame(game, { games: 6, mostTurns: 3000 }));
