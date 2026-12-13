import { describe, expect, it } from 'vitest';
import { stressRun, stressScreen } from '../../test/screen-stress';
import { nearlyFinished, pick, simulate } from '../../test/simulate';
import { mount } from './index';
import { GUESSES, erase, isOver, isValidState, isWon, newRound, submit, type, useHint, type State } from './logic';
import { ANSWERS } from './words';

/** A move: type a letter, rub one out, guess a word from the list, or take a Hint. */
function step(s: State, rng: () => number): State | null {
  const r = rng();
  if (r < 0.15) return useHint(s)!;
  if (s.current.length === 5) return submit(s) ?? erase(s);
  if (r < 0.25 && s.current) return erase(s);
  if (r < 0.5 && !s.current) return { ...s, current: pick(ANSWERS, rng) };
  return type(s, 'abcdefghijklmnopqrstuvwxyz'[Math.floor(rng() * 26)]);
}

describe('Five Letters, many games', () => {
  it('every round ends within six guesses, and the stats add up', () => {
    simulate<State>({
      games: 300,
      maxSteps: 300,
      start: (rng) => newRound(undefined, rng),
      step,
      isOver,
      isValid: isValidState,
      check: (prev, next) => {
        expect(next.guesses.length - prev.guesses.length).toBeGreaterThanOrEqual(0);
        expect(next.guesses.length).toBeLessThanOrEqual(GUESSES);
      },
      end: (s) => {
        expect(s.stats.played).toBe(1);
        expect(s.stats.won).toBe(isWon(s) ? 1 : 0);
      },
    });
  }, 60_000);

  // Its own command (npm run test:stress), so it doesn't slow the simulations down.
  it.skipIf(!stressRun)('survives random tapping on the screen, and a finished game stays finished', () => {
    const near = nearlyFinished<State>({ games: 5, maxSteps: 300, start: (rng) => newRound(undefined, rng), step, isOver }, 3);
    const won: State = { answer: 'crane', guesses: ['crane'], current: '', stats: { won: 1, played: 1, streak: 1 } };
    const { finishedSteps } = stressScreen({ id: 'fiveletters', mount, isValid: isValidState, steps: 150, starts: [won, ...near], stepsFromStart: 20, isOver });
    expect(finishedSteps).toBeGreaterThan(0); // the check above really ran
  }, 120_000);
});
