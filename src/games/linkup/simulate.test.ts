import { describe, expect, it } from 'vitest';
import { stressRun, stressScreen } from '../../test/screen-stress';
import { nearlyFinished, pick, simulate } from '../../test/simulate';
import { mount } from './index';
import { LEVELS, begin, extend, hint, isSolved, isValidState, neighbors, newGame, type Level, type State } from './logic';

const levels = Object.keys(LEVELS) as Level[];

/**
 * A move: start a line somewhere and wander it a few squares, or now and then take a Hint.
 * After 30 moves it only takes Hints, as a player giving up would: each draws a pair's
 * line for good (later Hints only cut lines that aren't drawn as the puzzle was cut), so
 * the puzzle must then be solved within one Hint per pair.
 */
let moves = 0;
function step(s: State, rng: () => number): State | null {
  if (!s.paths.some((p) => p.length)) moves = 0;
  if (++moves > 30 || rng() < 0.25) return hint(s)!.state;
  const starts = [...s.ends.flat(), ...s.paths.flat()];
  const started = begin(s, pick(starts, rng))!;
  let t = started.state;
  for (let n = 0; n < 4; n++) {
    const end = t.paths[started.pair].at(-1)!;
    const next = extend(t, started.pair, pick(neighbors(s.size, end), rng));
    if (next) t = next;
  }
  return t;
}

describe('Link Up, many games', () => {
  it('random drawing and Hints always finish, and lines stay legal', () => {
    simulate<State>({
      games: 300,
      maxSteps: 40,
      start: (rng, i) => {
        moves = 0;
        return newGame(levels[i % 3], rng);
      },
      step,
      isOver: isSolved,
      isValid: isValidState,
      check: (prev, next) => {
        // No square ever holds two lines.
        expect(new Set(next.paths.flat()).size).toBe(next.paths.flat().length);
        expect(next.ends).toEqual(prev.ends);
      },
    });
  }, 60_000);

  // Its own command (npm run test:stress), so it doesn't slow the simulations down.
  it.skipIf(!stressRun)('survives random tapping on the screen, and a finished game stays finished', () => {
    const start = (rng: () => number) => newGame('small', rng);
    const near = nearlyFinished<State>({ games: 5, maxSteps: 40, start: (rng) => ((moves = 0), start(rng)), step, isOver: isSolved }, 2);
    const s = newGame('small');
    const done: State = { ...s, paths: s.solution.map((p) => p.slice()) };
    const { finishedSteps } = stressScreen({ id: 'linkup', mount, isValid: isValidState, steps: 150, starts: [done, ...near], stepsFromStart: 20, isOver: isSolved });
    expect(finishedSteps).toBeGreaterThan(0); // the check above really ran
  }, 120_000);
});
