import { describe, expect, it } from 'vitest';
import { stressRun, stressScreen } from '../../test/screen-stress';
import { nearlyFinished, simulate, type Simulation } from '../../test/simulate';
import { levelFor, strongShare } from '../../test/strength';
import { mount } from './index';
import { GOAL, LETTERS, chooseLetter, isValidState, newGame, nextRound, play, type Player, type State } from './logic';

/** How a whole game is played: you add random letters, mostly safe ones; the computer plays its level. */
const wholeGame: Pick<Simulation<State>, 'maxSteps' | 'start' | 'step' | 'isOver'> = {
  maxSteps: 400,
  start: (_rng, i) => newGame(i % 2 ? 'easy' : 'strong'),
  step: (s, rng) => {
    if (s.phase === 'roundOver') return nextRound(s);
    if (s.turn === 'computer') return play(s, chooseLetter(s, rng));
    return play(s, rng() < 0.7 ? chooseLetter({ ...s, level: 'easy' }, rng) : LETTERS[Math.floor(rng() * 26)]);
  },
  isOver: (s) => s.phase === 'gameOver',
};

describe('Word Chain, many games', () => {
  it('every game ends with someone on 3, each round won by the player who didn’t lose it', () => {
    simulate<State>({
      ...wholeGame,
      games: 400,
      isValid: isValidState,
      check: (prev, next) => {
        if (prev.phase === 'playing' && next.phase !== 'playing') {
          const winner: Player = next.last!.loser === 'you' ? 'computer' : 'you';
          expect(next.score[winner]).toBe(prev.score[winner] + 1);
        }
      },
      end: (s) => expect(Math.max(s.score.you, s.score.computer)).toBe(GOAL),
    });
  });

  it('a Strong player beats an Easy one', () => {
    const share = strongShare<State>({
      games: 300,
      maxSteps: 400,
      start: () => newGame('strong'),
      step: (s, rng, strong) => {
        if (s.phase === 'roundOver') return nextRound(s);
        const side = s.turn === 'you' ? 0 : 1;
        return play(s, chooseLetter({ ...s, level: levelFor(side === strong) }, rng));
      },
      isOver: (s) => s.phase === 'gameOver',
      score: (s, strong) => (s.score[strong === 0 ? 'you' : 'computer'] >= GOAL ? 1 : 0),
    });
    expect(share).toBeGreaterThanOrEqual(0.9);
  });

  // Its own command (npm run test:stress), so it doesn't slow the simulations down.
  it.skipIf(!stressRun)('survives random tapping on the screen, and a finished game stays finished', () => {
    const near = nearlyFinished<State>({ ...wholeGame, games: 4 }, 3);
    const won: State = { ...newGame('easy'), chain: 'table', phase: 'gameOver', score: { you: GOAL, computer: 1 }, last: { loser: 'computer', why: 'word', chain: 'table' } };
    const { finishedSteps } = stressScreen({ id: 'wordchain', mount, isValid: isValidState, steps: 150, starts: [won, ...near], stepsFromStart: 20, isOver: (s) => s.phase === 'gameOver' });
    expect(finishedSteps).toBeGreaterThan(0); // the check above really ran
  }, 120_000);
});
