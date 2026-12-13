import { describe, expect, it } from 'vitest';
import { stressRun, stressScreen } from '../../test/screen-stress';
import { nearlyFinished, simulate } from '../../test/simulate';
import { mount } from './index';
import { COLORS, PEGS, clear, isOver, isValidState, newGame, put, submit, useHint, type State } from './logic';

/** A move: mostly random colors and guesses, now and then a clear or a Hint, as a player would. */
function step(s: State, rng: () => number): State | null {
  const r = rng();
  if (r < 0.1) return useHint(s)!;
  const filled = s.current.findIndex((c) => c !== null);
  if (r < 0.2 && filled >= 0) return clear(s, filled);
  return s.current.includes(null) ? put(s, Math.floor(rng() * COLORS)) : submit(s);
}

describe('Code Breaker, many games', () => {
  it('every game ends, with clues that match the code', () => {
    simulate<State>({
      games: 400,
      maxSteps: 200,
      start: (rng) => newGame(rng),
      step,
      isOver,
      isValid: isValidState,
      check: (prev, next) => {
        expect(next.guesses.length - prev.guesses.length).toBeGreaterThanOrEqual(0);
        expect(next.guesses.length - prev.guesses.length).toBeLessThanOrEqual(1);
        expect(next.current).toHaveLength(PEGS);
      },
    });
  }, 60_000);

  // Its own command (npm run test:stress), so it doesn't slow the simulations down.
  it.skipIf(!stressRun)('survives random tapping on the screen, and a finished game stays finished', () => {
    const near = nearlyFinished<State>({ games: 5, maxSteps: 200, start: (rng) => newGame(rng), step, isOver }, 4);
    const won: State = { secret: [0, 1, 2, 3], guesses: [{ code: [0, 1, 2, 3], clue: { exact: 4, near: 0 } }], current: [null, null, null, null] };
    const { finishedSteps } = stressScreen({ id: 'codebreaker', mount, isValid: isValidState, steps: 150, starts: [won, ...near], stepsFromStart: 20, isOver });
    expect(finishedSteps).toBeGreaterThan(0); // the check above really ran
  }, 120_000);
});
