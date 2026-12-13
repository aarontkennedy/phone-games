import { describe, expect, it } from 'vitest';
import { stressRun, stressScreen } from '../../test/screen-stress';
import { simulate } from '../../test/simulate';
import { mount } from './index';
import { SIZE, allOff, hint, isValidState, newGame, solve, tap, type State } from './logic';

describe('Lights, many games', () => {
  it('random taps and Hints always finish, and Hint always shortens the way', () => {
    simulate<State>({
      games: 300,
      maxSteps: 400,
      start: (rng) => newGame(rng),
      step: (s, rng) => {
        // Mostly random taps, then Hints to finish, as a player who gives up might.
        if (s.moves < 15 && rng() < 0.7) return tap(s, Math.floor(rng() * SIZE * SIZE));
        const before = solve(s.lights)!.length;
        const next = tap(s, hint(s)!)!;
        expect(solve(next.lights)!.length).toBe(before - 1);
        return next;
      },
      isOver: allOff,
      isValid: isValidState,
      check: (prev, next) => expect(next.moves).toBe(prev.moves + 1),
    });
  });

  // Its own command (npm run test:stress), so it doesn't slow the simulations down.
  it.skipIf(!stressRun)('survives random tapping on the screen, and a finished game stays finished', () => {
    const s = newGame();
    const done: State = { ...s, lights: s.lights.map(() => false), moves: s.fewest };
    const { finishedSteps } = stressScreen({ id: 'lights', mount, isValid: isValidState, steps: 150, starts: [done], stepsFromStart: 20, isOver: allOff });
    expect(finishedSteps).toBeGreaterThan(0); // the check above really ran
  }, 120_000);
});
