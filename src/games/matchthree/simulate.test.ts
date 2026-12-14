import { describe, expect, it } from 'vitest';
import { stressRun, stressScreen } from '../../test/screen-stress';
import { nearlyFinished, pick, simulate, type Simulation } from '../../test/simulate';
import { mount } from './index';
import { GEM_POINTS, KINDS, MOVES, SIZE, hint, isValidState, matches, newGame, possibleSwaps, swap, type State, type Turn } from './logic';

let last: Turn | null = null;

/** Half Hint's swaps, half random ones. */
const wholeGame: Pick<Simulation<State>, 'maxSteps' | 'start' | 'step' | 'isOver'> = {
  maxSteps: MOVES + 1,
  start: (rng) => newGame(rng),
  step: (s, rng) => {
    const [a, b] = (rng() < 0.5 && hint(s)) || pick(possibleSwaps(s.board), rng);
    last = swap(s, a, b, rng);
    return last?.state ?? null;
  },
  isOver: (s) => s.over,
};

describe('Match Three, many whole games', () => {
  it('every swap makes a line, chains score right, the board stays full with a swap to make, and 30 swaps end it', () => {
    let chains = 0;
    simulate<State>({
      ...wholeGame,
      games: 400,
      isValid: isValidState,
      check: (prev, next) => {
        const { swapped, steps, shuffled } = last!;
        expect(matches(swapped).size).toBeGreaterThan(0);
        expect(steps[0].cleared).toEqual([...matches(swapped)].sort((a, b) => a - b));
        steps.forEach((step, i) => {
          expect(step.board).toHaveLength(SIZE * SIZE);
          expect(step.board.every((v) => v >= 0 && v < KINDS)).toBe(true);
          if (i + 1 < steps.length) expect(steps[i + 1].cleared).toEqual([...matches(step.board)].sort((a, b) => a - b));
          else expect(matches(step.board).size).toBe(0);
        });
        const points = steps.reduce((sum, step, i) => sum + step.cleared.length * GEM_POINTS * (i + 1), 0);
        expect(next.score - prev.score).toBe(points);
        expect(next.moves).toBe(prev.moves - 1);
        if (!shuffled) expect(next.board).toEqual(steps.at(-1)!.board);
        if (steps.length > 1) chains++;
      },
      end: (s) => expect(s.moves).toBe(0),
    });
    expect(chains).toBeGreaterThan(100);
  }, 120_000);

  it.skipIf(!stressRun)('survives random tapping on the screen, and a finished game stays finished', () => {
    const { finishedSteps } = stressScreen({
      id: 'matchthree',
      mount,
      isValid: isValidState,
      steps: 150,
      starts: [...nearlyFinished({ ...wholeGame, games: 2 }, 0), ...nearlyFinished({ ...wholeGame, games: 2 }, 2)],
      stepsFromStart: 40,
      isOver: wholeGame.isOver,
    });
    expect(finishedSteps).toBeGreaterThan(0);
  }, 120_000);
});
