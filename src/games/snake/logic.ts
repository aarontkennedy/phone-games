// Snake: steer a snake around a walled square, eating food. Each piece makes it one square
// longer. Run into a wall or your own body and the game is over; fill the whole board and
// you win. The snake moves one square a tick; the screen sets the pace. Pure functions:
// every move returns a new State.
import { randomInt, type Rng } from '../../core/random';

export const SIZE = 13;
export const START_LENGTH = 3;
/** Turns waiting to happen, so two quick swipes (up then left) both count. */
export const QUEUE = 2;

export type Dir = 'up' | 'down' | 'left' | 'right';
export const DIRS: readonly Dir[] = ['up', 'down', 'left', 'right'];
const STEP: Record<Dir, [number, number]> = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };
const OPPOSITE: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };

export interface State {
  /** The squares the snake covers, head first (row * SIZE + column). */
  snake: number[];
  dir: Dir;
  /** Turns asked for but not made yet. */
  queued: Dir[];
  /** The food's square, or -1 once the board is full. */
  food: number;
  score: number;
  /** 'wall' or 'self' once it crashes, 'full' once it fills the board. */
  end: null | 'wall' | 'self' | 'full';
}

/** A random empty square for the food, or -1 if there's none. */
function placeFood(snake: readonly number[], rng: Rng): number {
  const taken = new Set(snake);
  const free = Array.from({ length: SIZE * SIZE }, (_, i) => i).filter((i) => !taken.has(i));
  return free.length ? free[randomInt(free.length, rng)] : -1;
}

export function newGame(rng: Rng = Math.random): State {
  const mid = Math.floor(SIZE / 2);
  const snake = Array.from({ length: START_LENGTH }, (_, i) => mid * SIZE + (mid - 2) + (START_LENGTH - 1 - i));
  return { snake, dir: 'right', queued: [], food: placeFood(snake, rng), score: 0, end: null };
}

/**
 * Asks for a turn. It's made on a later tick. A turn straight back on itself, or one the
 * snake is already making, is ignored.
 */
export function turn(s: State, dir: Dir): State {
  const last = s.queued.at(-1) ?? s.dir;
  if (s.end || dir === last || dir === OPPOSITE[last] || s.queued.length >= QUEUE) return s;
  return { ...s, queued: [...s.queued, dir] };
}

/** One square forward: eat, grow, or crash. */
export function tick(s: State, rng: Rng = Math.random): State {
  if (s.end) return s;
  const [dir, ...queued] = s.queued.length ? s.queued : [s.dir];
  const head = s.snake[0];
  const [dr, dc] = STEP[dir];
  const r = Math.floor(head / SIZE) + dr;
  const c = (head % SIZE) + dc;
  if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) return { ...s, dir, queued, end: 'wall' };
  const next = r * SIZE + c;
  const eats = next === s.food;
  // The tail moves out of the way this tick, unless the snake is growing.
  const body = eats ? s.snake : s.snake.slice(0, -1);
  if (body.includes(next)) return { ...s, dir, queued, end: 'self' };
  const snake = [next, ...body];
  const food = eats ? placeFood(snake, rng) : s.food;
  return { snake, dir, queued, food, score: s.score + (eats ? 1 : 0), end: food === -1 ? 'full' : null };
}

/** Whether two squares are side by side. */
const touching = (a: number, b: number) => Math.abs(Math.floor(a / SIZE) - Math.floor(b / SIZE)) + Math.abs((a % SIZE) - (b % SIZE)) === 1;

export function isValidState(s: unknown): s is State {
  const st = s as State | null;
  if (!st || !Array.isArray(st.snake) || st.snake.length < START_LENGTH || st.snake.length > SIZE * SIZE) return false;
  if (!st.snake.every((i) => Number.isInteger(i) && i >= 0 && i < SIZE * SIZE) || new Set(st.snake).size !== st.snake.length) return false;
  if (!st.snake.every((sq, i) => i === 0 || touching(st.snake[i - 1], sq))) return false;
  if (!DIRS.includes(st.dir) || !Array.isArray(st.queued) || st.queued.length > QUEUE || !st.queued.every((d) => DIRS.includes(d))) return false;
  if (![null, 'wall', 'self', 'full'].includes(st.end)) return false;
  if (st.score !== st.snake.length - START_LENGTH) return false;
  if (st.end === 'full') return st.food === -1 && st.snake.length === SIZE * SIZE;
  return Number.isInteger(st.food) && st.food >= 0 && st.food < SIZE * SIZE && !st.snake.includes(st.food);
}
