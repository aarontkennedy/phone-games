import { describe, expect, it } from 'vitest';
import { stressRun, stressScreen } from '../../test/screen-stress';
import { nearlyFinished, pick, simulate, type Simulation } from '../../test/simulate';
import { mount } from './index';
import { SHAPES, fitsAnywhere, fullLines, hint, isValidState, linePoints, newGame, place, spots, type Placed, type State } from './logic';

const filledCount = (b: number[]) => b.filter(Boolean).length;
let last: Placed | null = null;

/** Half the moves are Hint's, half random, so both tidy and messy boards come up. */
const wholeGame: Pick<Simulation<State>, 'maxSteps' | 'start' | 'step' | 'isOver'> = {
  maxSteps: 2000,
  start: (rng) => newGame(rng),
  step: (s, rng) => {
    let move: { slot: number; r: number; c: number } | null = null;
    if (rng() < 0.5) move = hint(s);
    if (!move) {
      const options = s.tray.flatMap((name, slot) => (name === null ? [] : spots(s.board, name).map(([r, c]) => ({ slot, r, c }))));
      move = options.length ? pick(options, rng) : null;
    }
    last = move ? place(s, move.slot, move.r, move.c, rng) : null;
    return last?.state ?? null;
  },
  isOver: (s) => s.over,
};

describe('Block Puzzle, many whole games', () => {
  it('pieces land where they fit, full lines clear and score right, and the game ends when nothing fits', () => {
    const finished = simulate<State>({
      ...wholeGame,
      games: 400,
      isValid: isValidState,
      check: (prev, next) => {
        const { filled, cleared, lines } = last!;
        for (const i of filled) expect(prev.board[i]).toBe(0);
        expect(filledCount(next.board)).toBe(filledCount(prev.board) + filled.length - cleared.length);
        expect(next.score - prev.score).toBe(filled.length + linePoints(lines));
        // A line is 8 squares; a row and a column crossing share one.
        if (lines === 0) expect(cleared).toHaveLength(0);
        else expect(cleared.length).toBeGreaterThanOrEqual(lines * 8 - (lines * lines) / 4);
        expect(fullLines(next.board)).toEqual({ rows: [], cols: [] });
        const used = prev.tray.filter((t) => t !== null).length;
        const left = next.tray.filter((t) => t !== null).length;
        expect(left === used - 1 || (used === 1 && left === 3)).toBe(true);
      },
      end: (s) => {
        for (const t of s.tray) if (t !== null) expect(fitsAnywhere(s.board, t)).toBe(false);
      },
    });
    // Games last a while and clear lines.
    expect(finished.reduce((a, s) => a + s.score, 0) / finished.length).toBeGreaterThan(100);
    expect(Object.keys(SHAPES).length).toBeGreaterThan(10);
  }, 120_000);

  it.skipIf(!stressRun)('survives random tapping on the screen, and a finished game stays finished', () => {
    const { finishedSteps } = stressScreen({
      id: 'blockpuzzle',
      mount,
      isValid: isValidState,
      steps: 150,
      starts: [...nearlyFinished({ ...wholeGame, games: 2 }, 0), ...nearlyFinished({ ...wholeGame, games: 2 }, 3)],
      stepsFromStart: 30,
      isOver: wholeGame.isOver,
    });
    expect(finishedSteps).toBeGreaterThan(0);
  }, 120_000);
});
