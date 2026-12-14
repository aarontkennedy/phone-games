import { describe, expect, it } from 'vitest';
import { stressRun, stressScreen } from '../../test/screen-stress';
import { nearlyFinished, simulate, type Simulation } from '../../test/simulate';
import { PADDLE_SPEED, SPEEDS, mount } from './index';
import { BALL_R, BRICK_POINTS, H, PADDLE_Y, W, isValidState, launch, movePaddle, newGame, speedFor, step, type Events, type State } from './logic';

const FRAME = 1 / 60;
let last: Events | null = null;
/** How far off the player aims, chosen afresh each time the ball goes up. */
let error = 0;

/** Where the ball will cross the paddle's top, bouncing off the side walls on the way. */
function landing(s: State): number {
  const t = (PADDLE_Y - BALL_R - s.ball.y) / s.ball.dy;
  const span = W - 2 * BALL_R;
  const raw = s.ball.x - BALL_R + s.ball.dx * t;
  const folded = ((raw % (2 * span)) + 2 * span) % (2 * span);
  return BALL_R + (folded > span ? 2 * span - folded : folded);
}

/**
 * A player who moves the paddle, at its top speed, to where the ball will come down, but
 * aims a little off each time, so now and then misses. Games mix the three speeds.
 */
const wholeGame: Pick<Simulation<State>, 'maxSteps' | 'start' | 'step' | 'isOver'> = {
  maxSteps: 400_000,
  start: () => newGame(),
  step: (s, rng) => {
    const base = [SPEEDS.slow, SPEEDS.medium, SPEEDS.fast][s.level % 3];
    if (!s.launched) {
      last = { broke: [], missed: false, cleared: false };
      return launch(movePaddle(s, BALL_R + rng() * (W - 2 * BALL_R)), rng);
    }
    if (s.ball.dy < 0) error = (rng() - 0.5) * 90;
    const aim = s.ball.dy > 0 ? landing(s) + error : W / 2;
    const move = Math.max(-PADDLE_SPEED * FRAME, Math.min(PADDLE_SPEED * FRAME, aim - s.paddle));
    const out = step(movePaddle(s, s.paddle + move), FRAME, speedFor(base, s.level));
    last = out.events;
    return out.state;
  },
  isOver: (s) => s.over,
};

describe('Bricks, many whole games', () => {
  it('the ball stays in the field, bricks score 10 each, misses cost a ball, and a cleared wall is the next level', () => {
    let levels = 0;
    const finished = simulate<State>({
      ...wholeGame,
      games: 60,
      isValid: isValidState,
      check: (prev, next) => {
        const { broke, missed, cleared } = last!;
        expect(next.score - prev.score).toBe(broke.length * BRICK_POINTS);
        for (const i of broke) expect(prev.bricks[i]).toBe(true);
        expect(broke.length).toBeLessThanOrEqual(2);
        expect(next.balls).toBe(prev.balls - (missed ? 1 : 0));
        expect(next.level).toBe(prev.level + (cleared ? 1 : 0));
        if (cleared) levels++;
        if (next.launched) {
          expect(next.ball.x).toBeGreaterThanOrEqual(BALL_R);
          expect(next.ball.x).toBeLessThanOrEqual(W - BALL_R);
          expect(next.ball.y).toBeGreaterThanOrEqual(BALL_R);
          expect(next.ball.y).toBeLessThanOrEqual(H + BALL_R);
          // Never stuck going nearly sideways forever.
          expect(Math.abs(next.ball.dy)).toBeGreaterThan(0.05);
        }
      },
      end: (s) => expect(s.balls).toBe(0),
    });
    expect(levels).toBeGreaterThan(15);
    expect(finished.reduce((a, s) => a + s.score, 0) / finished.length).toBeGreaterThan(200);
  }, 120_000);

  it.skipIf(!stressRun)('survives random tapping on the screen, and a finished game stays finished', () => {
    const { finishedSteps } = stressScreen({
      id: 'bricks',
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
