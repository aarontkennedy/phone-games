import { describe, expect, it } from 'vitest';
import { stressRun, stressScreen } from '../../test/screen-stress';
import { nearlyFinished, pick, simulate } from '../../test/simulate';
import { mount } from './index';
import { assign, clear, hint, isSolved, isValidState, newGame, usedNumbers, type State } from './logic';

/** A move: put a random letter on a number, take one off, or take a Hint. */
function step(s: State, rng: () => number): State | null {
  const r = rng();
  if (r < 0.2) return hint(s, pick(usedNumbers(s), rng))!.state;
  const n = pick(usedNumbers(s), rng);
  if (r < 0.3) return clear(s, n) ?? hint(s)!.state;
  return assign(s, n, 'abcdefghijklmnopqrstuvwxyz'[Math.floor(rng() * 26)]) ?? hint(s)!.state;
}

describe('Codeword, many games', () => {
  it('random letters and Hints always finish, and no letter is ever on two numbers', () => {
    simulate<State>({
      games: 40,
      maxSteps: 300,
      start: (rng) => newGame(rng),
      step,
      isOver: isSolved,
      isValid: isValidState,
      check: (prev, next) => {
        const placed = next.guesses.filter(Boolean);
        expect(new Set(placed).size).toBe(placed.length);
        expect(next.numbers).toEqual(prev.numbers);
      },
    });
  }, 60_000);

  // Its own command (npm run test:stress), so it doesn't slow the simulations down.
  it.skipIf(!stressRun)('survives random tapping on the screen, and a finished game stays finished', () => {
    const near = nearlyFinished<State>({ games: 3, maxSteps: 300, start: (rng) => newGame(rng), step, isOver: isSolved }, 2);
    const s = newGame();
    const done: State = { ...s, guesses: s.key.slice() };
    const { finishedSteps } = stressScreen({ id: 'codeword', mount, isValid: isValidState, steps: 150, starts: [done, ...near], stepsFromStart: 20, isOver: isSolved });
    expect(finishedSteps).toBeGreaterThan(0); // the check above really ran
  }, 120_000);
});
