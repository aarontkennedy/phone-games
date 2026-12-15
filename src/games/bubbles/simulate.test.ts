import { describe, expect, it } from 'vitest';
import { stressRun, stressScreen } from '../../test/screen-stress';
import { nearlyFinished, simulate, type Simulation } from '../../test/simulate';
import { mount } from './index';
import { CLEAR_BONUS, COLS, DROP_POINTS, MAX_AIM, POP_POINTS, ROWS, hint, isValidState, kindsLeft, newGame, rowEvery, shoot, swapNext, type Shot, type State } from './logic';

let last: Shot | null = null;

/** A player who takes the Hint's shot most of the time, and otherwise shoots anywhere. */
const wholeGame: Pick<Simulation<State>, 'maxSteps' | 'start' | 'step' | 'isOver'> = {
  maxSteps: 3000,
  start: (rng) => newGame(rng),
  step: (s, rng) => {
    let from = s;
    let angle = (rng() * 2 - 1) * MAX_AIM;
    if (rng() < 0.75) {
      const tip = hint(s)!;
      if (tip.swap) from = swapNext(s);
      angle = tip.angle;
    }
    last = shoot(from, angle, rng);
    return last && last.state;
  },
  isOver: (s) => s.over,
};

describe('Bubble Shooter, many whole games', () => {
  it('pops score 10 and drops 20 each, misses bring rows down, cleared boards are the next level, and nothing floats', () => {
    let levels = 0;
    let rows = 0;
    const finished = simulate<State>({
      ...wholeGame,
      games: 30,
      isValid: isValidState,
      check: (prev, next) => {
        const shot = last!;
        expect(shot.popped.length === 0 || shot.popped.length >= 3).toBe(true);
        if (shot.popped.length) expect(shot.popped).toContain(shot.cell);
        if (!shot.popped.length) expect(shot.dropped).toEqual([]);
        const bonus = shot.cleared ? CLEAR_BONUS : 0;
        expect(next.score - prev.score).toBe(shot.popped.length * POP_POINTS + shot.dropped.length * DROP_POINTS + bonus);
        expect(next.level).toBe(prev.level + (shot.cleared ? 1 : 0));
        if (shot.cleared) levels++;
        if (shot.added) {
          rows++;
          expect(prev.misses).toBe(rowEvery(prev.level) - 1);
        }
        if (!shot.cleared && !shot.added) expect(next.misses).toBe(shot.popped.length ? 0 : prev.misses + 1);
        // The bubbles you're given are kinds still on the board.
        expect(kindsLeft(next.cells)).toContain(next.current);
        expect(kindsLeft(next.cells)).toContain(next.next);
        expect(next.over).toBe(next.cells.slice((ROWS - 1) * COLS).some((k) => k >= 0));
      },
    });
    expect(levels).toBeGreaterThan(30);
    expect(rows).toBeGreaterThan(100);
    expect(finished.reduce((a, s) => a + s.score, 0) / finished.length).toBeGreaterThan(1000);
  }, 120_000);

  it.skipIf(!stressRun)('survives random tapping on the screen, and a finished game stays finished', () => {
    const { finishedSteps } = stressScreen({
      id: 'bubbles',
      mount,
      isValid: isValidState,
      steps: 150,
      starts: nearlyFinished({ ...wholeGame, games: 3 }, 1),
      stepsFromStart: 30,
      isOver: wholeGame.isOver,
    });
    expect(finishedSteps).toBeGreaterThan(0);
  }, 120_000);
});
