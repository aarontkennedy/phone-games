// Bricks: bounce a ball off a paddle into rows of bricks. Each brick the ball hits breaks.
// Break them all for the next level, a little faster. Miss the ball and you lose one; lose
// all three and the game is over. Positions are in board units (300 wide, 400 tall); the
// screen scales them. Pure functions: step() moves the game on by a slice of time.
import { type Rng } from '../../core/random';

export const W = 300;
export const H = 400;
export const BALL_R = 6;
export const PADDLE_W = 64;
export const PADDLE_H = 10;
export const PADDLE_Y = 368; // top of the paddle
export const COLS = 7;
export const ROWS = 6;
export const BRICK_W = 36;
export const BRICK_H = 14;
const GAP = 4;
const LEFT = (W - COLS * BRICK_W - (COLS - 1) * GAP) / 2;
const TOP = 44;
export const BALLS = 3;
export const BRICK_POINTS = 10;
/** The steepest a ball leaves the paddle, from straight up: hits near its ends angle more. */
const MAX_ANGLE = (60 * Math.PI) / 180;
/** Each level is this much faster than the one before. */
const PER_LEVEL = 0.06;

export interface Ball {
  x: number;
  y: number;
  /** Its direction, a unit vector. */
  dx: number;
  dy: number;
}

export interface State {
  level: number;
  balls: number;
  score: number;
  /** Which bricks are still standing, row by row from the top. */
  bricks: boolean[];
  ball: Ball;
  /** The paddle's middle. */
  paddle: number;
  /** False while the ball sits on the paddle waiting to go. */
  launched: boolean;
  over: boolean;
}

/** A brick's box: left, top, right, bottom. */
export function brickBox(i: number): [number, number, number, number] {
  const r = Math.floor(i / COLS);
  const c = i % COLS;
  const x = LEFT + c * (BRICK_W + GAP);
  const y = TOP + r * (BRICK_H + GAP);
  return [x, y, x + BRICK_W, y + BRICK_H];
}

/** The bricks for a level: a full wall, then a few shapes in turn. */
export function layout(level: number): boolean[] {
  const shapes: ((r: number, c: number) => boolean)[] = [
    () => true,
    (r, c) => Math.abs(c - 3) <= r, // a pyramid
    (r) => r % 2 === 0 || r === ROWS - 1, // stripes
    (r, c) => (r + c) % 2 === 0, // a checkerboard
  ];
  const shape = shapes[(level - 1) % shapes.length];
  return Array.from({ length: ROWS * COLS }, (_, i) => shape(Math.floor(i / COLS), i % COLS));
}

const onPaddle = (paddle: number): Ball => ({ x: paddle, y: PADDLE_Y - BALL_R, dx: 0, dy: -1 });

export function newGame(): State {
  return { level: 1, balls: BALLS, score: 0, bricks: layout(1), ball: onPaddle(W / 2), paddle: W / 2, launched: false, over: false };
}

/** The ball's speed in units a second on a level, from the base speed the player chose. */
export const speedFor = (base: number, level: number): number => base * (1 + PER_LEVEL * (level - 1));

/** Moves the paddle's middle to x, kept on the board. The ball rides along until it's launched. */
export function movePaddle(s: State, x: number): State {
  const paddle = Math.min(Math.max(x, PADDLE_W / 2), W - PADDLE_W / 2);
  return { ...s, paddle, ball: s.launched ? s.ball : onPaddle(paddle) };
}

/** Sends the ball up from the paddle, a little to one side. */
export function launch(s: State, rng: Rng = Math.random): State {
  if (s.launched || s.over) return s;
  const angle = ((rng() < 0.5 ? -1 : 1) * 25 * Math.PI) / 180;
  return { ...s, launched: true, ball: { ...s.ball, dx: Math.sin(angle), dy: -Math.cos(angle) } };
}

/** What happened during a step, for the screen to say and show. */
export interface Events {
  broke: number[];
  missed: boolean;
  cleared: boolean;
}

/**
 * Moves the game on by `seconds` at `speed` units a second, in small slices so the ball
 * never skips through a brick. Returns the new state and what happened.
 */
export function step(s: State, seconds: number, speed: number): { state: State; events: Events } {
  const events: Events = { broke: [], missed: false, cleared: false };
  if (!s.launched || s.over) return { state: s, events };
  let { x, y, dx, dy } = s.ball;
  const bricks = [...s.bricks];
  let score = s.score;
  let left = seconds * speed;
  while (left > 0) {
    const d = Math.min(left, BALL_R / 2);
    left -= d;
    x += dx * d;
    y += dy * d;
    // Walls: left, right and top.
    if (x < BALL_R) [x, dx] = [BALL_R, Math.abs(dx)];
    if (x > W - BALL_R) [x, dx] = [W - BALL_R, -Math.abs(dx)];
    if (y < BALL_R) [y, dy] = [BALL_R, Math.abs(dy)];
    // The paddle: the farther from its middle, the steeper the bounce.
    const half = PADDLE_W / 2;
    if (dy > 0 && y + BALL_R >= PADDLE_Y && y + BALL_R <= PADDLE_Y + PADDLE_H + d && x >= s.paddle - half - BALL_R && x <= s.paddle + half + BALL_R) {
      const off = Math.min(Math.max((x - s.paddle) / half, -1), 1);
      dx = Math.sin(off * MAX_ANGLE);
      dy = -Math.cos(off * MAX_ANGLE);
      y = PADDLE_Y - BALL_R;
    }
    // Bricks: the first one touched breaks, and the ball bounces off the side it hit.
    for (let i = 0; i < bricks.length; i++) {
      if (!bricks[i]) continue;
      const [bl, bt, br, bb] = brickBox(i);
      const nx = Math.min(Math.max(x, bl), br);
      const ny = Math.min(Math.max(y, bt), bb);
      if ((x - nx) ** 2 + (y - ny) ** 2 > BALL_R ** 2) continue;
      bricks[i] = false;
      score += BRICK_POINTS;
      events.broke.push(i);
      // Over or under the brick: bounce up or down; beside it: bounce sideways.
      const fromSide = (x < bl || x > br) && y >= bt && y <= bb;
      if (fromSide) dx = x < bl ? -Math.abs(dx) : Math.abs(dx);
      else dy = y < bt ? -Math.abs(dy) : Math.abs(dy);
      break;
    }
    if (!bricks.some(Boolean)) {
      events.cleared = true;
      const level = s.level + 1;
      return { state: { ...s, level, score, bricks: layout(level), ball: onPaddle(s.paddle), launched: false }, events };
    }
    if (y - BALL_R > H) {
      events.missed = true;
      const balls = s.balls - 1;
      return { state: { ...s, balls, score, bricks, ball: onPaddle(s.paddle), launched: false, over: balls === 0 }, events };
    }
  }
  return { state: { ...s, score, bricks, ball: { x, y, dx, dy } }, events };
}

const finite = (n: unknown) => typeof n === 'number' && Number.isFinite(n);

export function isValidState(s: unknown): s is State {
  const st = s as State | null;
  if (!st || !Number.isInteger(st.level) || st.level < 1 || !Number.isInteger(st.balls) || st.balls < 0 || st.balls > BALLS) return false;
  if (!Number.isInteger(st.score) || st.score < 0 || st.score % BRICK_POINTS !== 0) return false;
  if (!Array.isArray(st.bricks) || st.bricks.length !== ROWS * COLS || !st.bricks.every((b) => typeof b === 'boolean') || !st.bricks.some(Boolean)) return false;
  if (typeof st.launched !== 'boolean' || typeof st.over !== 'boolean' || st.over !== (st.balls === 0)) return false;
  if (!finite(st.paddle) || st.paddle < PADDLE_W / 2 || st.paddle > W - PADDLE_W / 2) return false;
  const b = st.ball;
  if (!b || ![b.x, b.y, b.dx, b.dy].every(finite) || Math.abs(Math.hypot(b.dx, b.dy) - 1) > 1e-6) return false;
  return b.x >= 0 && b.x <= W && b.y >= 0 && b.y <= H + BALL_R * 2;
}
