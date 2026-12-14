import { describe, expect, it } from 'vitest';
import { seededRng } from '../../core/random';
import { BALLS, BALL_R, BRICK_POINTS, COLS, H, PADDLE_W, PADDLE_Y, ROWS, W, brickBox, isValidState, launch, layout, movePaddle, newGame, speedFor, step, type State } from './logic';

/** A game with the ball in flight at (x, y), heading (dx, dy), and only the given bricks standing. */
function flying(x: number, y: number, dx: number, dy: number, standing: number[] = [0], paddle = W / 2): State {
  const len = Math.hypot(dx, dy);
  const bricks = Array<boolean>(ROWS * COLS).fill(false);
  for (const i of standing) bricks[i] = true;
  return { ...newGame(), bricks, paddle, launched: true, ball: { x, y, dx: dx / len, dy: dy / len } };
}

describe('Bricks setup', () => {
  it('starts with a full wall, three balls, and the ball on the paddle', () => {
    const s = newGame();
    expect(s.bricks.every(Boolean)).toBe(true);
    expect(s.balls).toBe(BALLS);
    expect(s.launched).toBe(false);
    expect(s.ball.y).toBe(PADDLE_Y - BALL_R);
    expect(isValidState(s)).toBe(true);
  });

  it('lays the bricks out inside the field, without overlapping', () => {
    for (let i = 0; i < ROWS * COLS; i++) {
      const [l, t, r, b] = brickBox(i);
      expect(l).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThanOrEqual(W);
      expect(b).toBeLessThan(PADDLE_Y / 2);
      if (i % COLS) expect(l).toBeGreaterThan(brickBox(i - 1)[2]);
      expect(t).toBeGreaterThan(0);
    }
  });

  it('has a different shape each level, every one with bricks', () => {
    const shapes = [1, 2, 3, 4].map((l) => layout(l).join());
    expect(new Set(shapes).size).toBe(4);
    expect(layout(5)).toEqual(layout(1));
    for (let l = 1; l <= 8; l++) expect(layout(l).some(Boolean)).toBe(true);
    expect(speedFor(300, 1)).toBe(300);
    expect(speedFor(300, 3)).toBeCloseTo(336);
  });
});

describe('Bricks paddle and launch', () => {
  it('moves the paddle, kept on the board, with the waiting ball on it', () => {
    let s = movePaddle(newGame(), 40);
    expect(s.paddle).toBe(40);
    expect(s.ball.x).toBe(40);
    s = movePaddle(s, -100);
    expect(s.paddle).toBe(PADDLE_W / 2);
    s = movePaddle(s, 1000);
    expect(s.paddle).toBe(W - PADDLE_W / 2);
    const inFlight = movePaddle(flying(100, 200, 0, -1), 50);
    expect(inFlight.ball.x).toBe(100); // a ball in flight stays where it is
  });

  it('launches the ball upward, a little to one side, once', () => {
    const s = launch(newGame(), seededRng(1));
    expect(s.launched).toBe(true);
    expect(s.ball.dy).toBeLessThan(-0.8);
    expect(Math.abs(s.ball.dx)).toBeGreaterThan(0.3);
    expect(launch(s)).toBe(s);
    expect(launch({ ...newGame(), balls: 0, over: true })).toEqual({ ...newGame(), balls: 0, over: true });
  });

  it('a ball on the paddle doesn’t move', () => {
    const s = newGame();
    expect(step(s, 1, 300).state).toBe(s);
  });
});

describe('Bricks bounces', () => {
  it('bounces off the side walls and the top', () => {
    let s = step(flying(10, 200, -1, -1), 0.05, 300).state;
    expect(s.ball.dx).toBeGreaterThan(0);
    s = step(flying(W - 10, 200, 1, -1), 0.05, 300).state;
    expect(s.ball.dx).toBeLessThan(0);
    s = step(flying(W / 2, 10, 0.3, -1, [ROWS * COLS - 1]), 0.05, 300).state;
    expect(s.ball.dy).toBeGreaterThan(0);
  });

  it('bounces off the paddle: straight up from the middle, angled from the ends', () => {
    const mid = step(flying(W / 2, PADDLE_Y - 10, 0, 1), 0.05, 300).state;
    expect(mid.ball.dy).toBeLessThan(0);
    expect(mid.ball.dx).toBeCloseTo(0);
    const end = step(flying(W / 2 + 30, PADDLE_Y - 10, 0, 1), 0.05, 300).state;
    expect(end.ball.dx).toBeGreaterThan(0.6);
    expect(end.ball.dy).toBeLessThan(0);
    const other = step(flying(W / 2 - 30, PADDLE_Y - 10, 0, 1), 0.05, 300).state;
    expect(other.ball.dx).toBeLessThan(-0.6);
  });

  it('breaks a brick it hits from below, scores, and bounces back down', () => {
    const [l, , r, b] = brickBox(10);
    const { state, events } = step(flying((l + r) / 2, b + 10, 0, -1, [10, 0]), 0.05, 300);
    expect(events.broke).toEqual([10]);
    expect(state.bricks[10]).toBe(false);
    expect(state.score).toBe(BRICK_POINTS);
    expect(state.ball.dy).toBeGreaterThan(0);
  });

  it('breaks a brick it hits from the side, and bounces sideways', () => {
    const [l, t, , b] = brickBox(10);
    const { state, events } = step(flying(l - 10, (t + b) / 2, 1, 0.05, [10, 0]), 0.05, 300);
    expect(events.broke).toEqual([10]);
    expect(state.ball.dx).toBeLessThan(0);
  });

  it('breaks a brick it hits from above too', () => {
    const [l, t, r] = brickBox(30);
    const { state } = step(flying((l + r) / 2, t - 10, 0, 1, [30, 0]), 0.05, 300);
    expect(state.bricks[30]).toBe(false);
    expect(state.ball.dy).toBeLessThan(0);
  });
});

describe('Bricks levels and balls', () => {
  it('clears a level by breaking the last brick: the next one, faster, waits on the paddle', () => {
    const [l, , r, b] = brickBox(3);
    const { state, events } = step({ ...flying((l + r) / 2, b + 10, 0, -1, [3]), score: 100 }, 0.05, 300);
    expect(events.cleared).toBe(true);
    expect(state.level).toBe(2);
    expect(state.bricks).toEqual(layout(2));
    expect(state.launched).toBe(false);
    expect(state.score).toBe(110);
    expect(isValidState(state)).toBe(true);
  });

  it('loses a ball past the paddle, and the game with the last one', () => {
    const miss = step(flying(10, H - 2, 0, 1), 0.05, 300);
    expect(miss.events.missed).toBe(true);
    expect(miss.state.balls).toBe(BALLS - 1);
    expect(miss.state.launched).toBe(false);
    expect(miss.state.over).toBe(false);
    const last = step({ ...flying(10, H - 2, 0, 1), balls: 1 }, 0.05, 300);
    expect(last.state.over).toBe(true);
    expect(isValidState(last.state)).toBe(true);
    expect(step(last.state, 1, 300).state).toBe(last.state);
  });
});

describe('isValidState', () => {
  it('turns away broken saves', () => {
    const s = newGame();
    expect(isValidState(null)).toBe(false);
    expect(isValidState({ ...s, level: 0 })).toBe(false);
    expect(isValidState({ ...s, balls: 4 })).toBe(false);
    expect(isValidState({ ...s, score: 15 })).toBe(false);
    expect(isValidState({ ...s, bricks: s.bricks.slice(1) })).toBe(false);
    expect(isValidState({ ...s, bricks: s.bricks.map(() => false) })).toBe(false);
    expect(isValidState({ ...s, over: true })).toBe(false);
    expect(isValidState({ ...s, paddle: 0 })).toBe(false);
    expect(isValidState({ ...s, ball: { x: 1, y: 1, dx: 1, dy: 1 } })).toBe(false);
    expect(isValidState({ ...s, ball: { x: NaN, y: 1, dx: 1, dy: 0 } })).toBe(false);
    expect(isValidState({ ...s, ball: { x: -5, y: 1, dx: 1, dy: 0 } })).toBe(false);
    expect(isValidState({ ...s, ball: null })).toBe(false);
  });
});
