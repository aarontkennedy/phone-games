import { describe, expect, it } from 'vitest';
import { stressRun, stressScreen } from '../../test/screen-stress';
import { nearlyFinished, pick, simulate, type Simulation } from '../../test/simulate';
import { mount } from './index';
import { DIRS, SIZE, START_LENGTH, isValidState, newGame, tick, turn, type Dir, type State } from './logic';

const row = (i: number) => Math.floor(i / SIZE);
const col = (i: number) => i % SIZE;

/** Heads for the food along a direction that doesn't crash at once; now and then turns at random. */
function steer(s: State, rng: () => number): Dir {
  const safe = DIRS.filter((d) => !tick({ ...s, queued: [d] }, () => 0).end || tick({ ...s, queued: [d] }, () => 0).end === 'full');
  if (!safe.length) return s.dir;
  if (rng() < 0.15) return pick(safe, rng);
  const dist = (d: Dir) => {
    const head = tick({ ...s, queued: [d] }, () => 0).snake[0];
    return Math.abs(row(head) - row(s.food)) + Math.abs(col(head) - col(s.food));
  };
  return safe.reduce((a, b) => (dist(b) < dist(a) ? b : a));
}

const wholeGame: Pick<Simulation<State>, 'maxSteps' | 'start' | 'step' | 'isOver'> = {
  maxSteps: 20_000,
  start: (rng) => newGame(rng),
  step: (s, rng) => tick(turn(s, steer(s, rng)), rng),
  isOver: (s) => s.end !== null,
};

describe('Snake, many whole games', () => {
  it('moves a square a tick, grows only by eating, and ends at a wall, itself, or a full board', () => {
    const finished = simulate<State>({
      ...wholeGame,
      games: 300,
      isValid: isValidState,
      check: (prev, next) => {
        if (next.end === 'wall' || next.end === 'self') {
          expect(next.snake).toEqual(prev.snake); // it stops where it crashed
          return;
        }
        const [h, p] = [next.snake[0], prev.snake[0]];
        expect(Math.abs(row(h) - row(p)) + Math.abs(col(h) - col(p))).toBe(1);
        const ate = h === prev.food;
        expect(next.snake.length).toBe(prev.snake.length + (ate ? 1 : 0));
        expect(next.score).toBe(prev.score + (ate ? 1 : 0));
        expect(next.snake.slice(1)).toEqual(ate ? prev.snake : prev.snake.slice(0, -1));
      },
      end: (s) => expect(['wall', 'self', 'full']).toContain(s.end),
    });
    expect(finished.reduce((a, s) => a + s.snake.length - START_LENGTH, 0) / finished.length).toBeGreaterThan(15);
  }, 120_000);

  it.skipIf(!stressRun)('survives random tapping on the screen, and a finished game stays finished', () => {
    const { finishedSteps } = stressScreen({
      id: 'snake',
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
