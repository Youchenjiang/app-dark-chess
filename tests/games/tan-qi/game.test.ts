import game from '../../../src/games/tan-qi';
import { checkGame } from '../checkGame';

describe('彈棋', () => checkGame(game, { games: 20, mostTurns: 400 }));
