// Bubble Shooter: aim and shoot coloured bubbles up at a cluster hanging from the top. A
// bubble sticks where it lands; three or more of one colour touching pop, and any that were
// hanging from them fall. Shots that pop nothing bring a new row down from the top before
// long. Clear them all for the next level; let them reach the line at the bottom and the
// game is over. Bubbles sit in offset rows, like a honeycomb. Positions are in board units
// (320 wide, 440 tall); the screen scales them.
import { randomInt, type Rng } from '../../core/random';

export const COLS = 8;
/** Rows of bubbles, counting the last one, which ends the game. */
export const ROWS = 11;
export const R = 20;
export const D = R * 2;
/** How far apart the rows are: offset rows of touching circles. */
export const ROW_H = R * Math.sqrt(3);
export const W = COLS * D;
export const H = 440;
/** Where shots start: the middle of the bubble waiting to go. */
export const LAUNCH_X = W / 2;
export const LAUNCH_Y = 410;
/** The steepest aim, from straight up: steeper would just roll along the side wall. */
export const MAX_AIM = (80 * Math.PI) / 180;
/** Kinds of bubble there are; early levels use fewer. */
export const KINDS = 6;
export const POP_POINTS = 10;
export const DROP_POINTS = 20;
export const CLEAR_BONUS = 100;
/** A shot stops when its middle comes this close to a bubble's: a little under touching, so it can slip through a near gap. */
const STICK = D * 0.8;

export interface State {
  /** Bubble kinds row by row from the top, or -1 for none. */
  cells: number[];
  /** Which rows are indented by half a bubble: row r is when (r + shift) is odd. */
  shift: 0 | 1;
  current: number;
  next: number;
  level: number;
  score: number;
  /** Shots in a row that popped nothing; enough of them bring a new row down. */
  misses: number;
  over: boolean;
}

export const kindsFor = (level: number): number => Math.min(KINDS, 3 + level);
/** Rows of bubbles a level starts with. */
export const startRows = (level: number): number => Math.min(8, 4 + level);
/** How many shots that pop nothing bring a new row down. */
export const rowEvery = (level: number): number => Math.max(3, 7 - level);

export const indented = (r: number, shift: number): boolean => (r + shift) % 2 === 1;
/** Whether row r has a place at column c: indented rows are one bubble shorter. */
export const isSlot = (r: number, c: number, shift: number): boolean =>
  r >= 0 && r < ROWS && c >= 0 && c < (indented(r, shift) ? COLS - 1 : COLS);

export function center(i: number, shift: number): [number, number] {
  const r = Math.floor(i / COLS);
  const c = i % COLS;
  return [R + c * D + (indented(r, shift) ? R : 0), R + r * ROW_H];
}

/** The places touching place i. */
export function neighbors(i: number, shift: number): number[] {
  const r = Math.floor(i / COLS);
  const c = i % COLS;
  const near: [number, number][] = [[r, c - 1], [r, c + 1]];
  const lean = indented(r, shift) ? 0 : -1;
  for (const dr of [-1, 1]) near.push([r + dr, c + lean], [r + dr, c + lean + 1]);
  return near.filter(([y, x]) => isSlot(y, x, shift)).map(([y, x]) => y * COLS + x);
}

/** Bubbles of one kind touching place i, i included. */
function group(cells: readonly number[], i: number, shift: number): number[] {
  const kind = cells[i];
  const seen = new Set([i]);
  const todo = [i];
  while (todo.length) {
    for (const n of neighbors(todo.pop()!, shift)) {
      if (!seen.has(n) && cells[n] === kind) {
        seen.add(n);
        todo.push(n);
      }
    }
  }
  return [...seen];
}

/** Bubbles not hanging from the top row through other bubbles. */
export function floating(cells: readonly number[], shift: number): number[] {
  const held = new Set<number>();
  const todo: number[] = [];
  for (let c = 0; c < COLS; c++) if (cells[c] >= 0) (held.add(c), todo.push(c));
  while (todo.length) {
    for (const n of neighbors(todo.pop()!, shift)) {
      if (!held.has(n) && cells[n] >= 0) {
        held.add(n);
        todo.push(n);
      }
    }
  }
  return cells.flatMap((k, i) => (k >= 0 && !held.has(i) ? [i] : []));
}

/** Kinds still on the board. */
export const kindsLeft = (cells: readonly number[]): number[] => [...new Set(cells.filter((k) => k >= 0))].sort((a, b) => a - b);

const pickKind = (cells: readonly number[], level: number, rng: Rng): number => {
  const left = kindsLeft(cells);
  return left.length ? left[randomInt(left.length, rng)] : randomInt(kindsFor(level), rng);
};

function fill(level: number, rng: Rng): number[] {
  const cells = Array<number>(ROWS * COLS).fill(-1);
  for (let i = 0; i < startRows(level) * COLS; i++) if (isSlot(Math.floor(i / COLS), i % COLS, 0)) cells[i] = randomInt(kindsFor(level), rng);
  return cells;
}

export function newGame(rng: Rng = Math.random, level = 1, score = 0): State {
  const cells = fill(level, rng);
  return { cells, shift: 0, current: pickKind(cells, level, rng), next: pickKind(cells, level, rng), level, score, misses: 0, over: false };
}

export const clampAim = (angle: number): number => Math.min(Math.max(angle, -MAX_AIM), MAX_AIM);

/** The aim, from straight up, that heads for the point (x, y). */
export const aimAt = (x: number, y: number): number => clampAim(Math.atan2(x - LAUNCH_X, LAUNCH_Y - Math.min(y, LAUNCH_Y - 1)));

export interface Flight {
  /** The corners of the shot's path: where it starts, each bounce off a side, and where it settles. */
  path: [number, number][];
  /** The place it settles in. */
  cell: number;
}

/** Where a shot at `angle` (from straight up) goes and settles. */
export function trace(s: Pick<State, 'cells' | 'shift'>, angle: number): Flight {
  const a = clampAim(angle);
  let x = LAUNCH_X;
  let y = LAUNCH_Y;
  let dx = Math.sin(a);
  const dy = -Math.cos(a);
  const path: [number, number][] = [[x, y]];
  const step = R / 5;
  /** Whether a bubble in the rows near y is close enough to stop the shot. */
  const hits = () => {
    const row = Math.round((y - R) / ROW_H);
    for (let r = Math.max(row - 1, 0); r <= Math.min(row + 1, ROWS - 1); r++) {
      for (let i = r * COLS; i < (r + 1) * COLS; i++) {
        if (s.cells[i] < 0) continue;
        const [bx, by] = center(i, s.shift);
        if ((bx - x) ** 2 + (by - y) ** 2 < STICK ** 2) return true;
      }
    }
    return false;
  };
  for (;;) {
    x += dx * step;
    y += dy * step;
    if (x < R || x > W - R) {
      const wall = x < R ? R : W - R;
      path.push([wall, y - (dy * (wall - x)) / -dx]);
      x = 2 * wall - x;
      dx = -dx;
    }
    if (y <= R || hits()) break;
  }
  // The nearest free place that hangs from the top or from a bubble.
  let cell = -1;
  let best = Infinity;
  for (let i = 0; i < s.cells.length; i++) {
    if (s.cells[i] >= 0 || !isSlot(Math.floor(i / COLS), i % COLS, s.shift)) continue;
    if (i >= COLS && !neighbors(i, s.shift).some((n) => s.cells[n] >= 0)) continue;
    const [cx, cy] = center(i, s.shift);
    const d = (cx - x) ** 2 + (cy - y) ** 2;
    if (d < best) [best, cell] = [d, i];
  }
  path.push(center(cell, s.shift));
  return { path, cell };
}

/** What sticking a bubble of `kind` at `cell` pops and drops. */
export function settle(cells: readonly number[], shift: number, cell: number, kind: number): { cells: number[]; popped: number[]; dropped: number[] } {
  const next = [...cells];
  next[cell] = kind;
  const same = group(next, cell, shift);
  if (same.length < 3) return { cells: next, popped: [], dropped: [] };
  for (const i of same) next[i] = -1;
  const dropped = floating(next, shift);
  for (const i of dropped) next[i] = -1;
  return { cells: next, popped: same.sort((a, b) => a - b), dropped };
}

export interface Shot extends Flight {
  state: State;
  popped: number[];
  dropped: number[];
  /** A new row came down after the shot. */
  added: boolean;
  /** The board was cleared, and the next level has begun. */
  cleared: boolean;
}

/** Shoots the waiting bubble at `angle`. */
export function shoot(s: State, angle: number, rng: Rng = Math.random): Shot | null {
  if (s.over) return null;
  const flight = trace(s, angle);
  const { cells, popped, dropped } = settle(s.cells, s.shift, flight.cell, s.current);
  let score = s.score + popped.length * POP_POINTS + dropped.length * DROP_POINTS;
  const out = { ...flight, popped, dropped, added: false, cleared: false };
  if (!kindsLeft(cells).length) {
    const level = s.level + 1;
    return { ...out, cleared: true, state: newGame(rng, level, score + CLEAR_BONUS) };
  }
  let shift = s.shift;
  let misses = popped.length ? 0 : s.misses + 1;
  let board = cells;
  // Too many misses: everything moves down a row and a new one comes in at the top.
  if (misses >= rowEvery(s.level) && !board.slice((ROWS - 1) * COLS).some((k) => k >= 0)) {
    shift = (shift ^ 1) as 0 | 1;
    const kinds = kindsLeft(board);
    board = [
      ...Array.from({ length: COLS }, (_, c) => (isSlot(0, c, shift) ? kinds[randomInt(kinds.length, rng)] : -1)),
      ...board.slice(0, (ROWS - 1) * COLS),
    ];
    misses = 0;
    out.added = true;
  }
  const over = board.slice((ROWS - 1) * COLS).some((k) => k >= 0);
  const left = kindsLeft(board);
  const current = left.includes(s.next) ? s.next : pickKind(board, s.level, rng);
  return { ...out, state: { cells: board, shift, current, next: pickKind(board, s.level, rng), level: s.level, score, misses, over } };
}

/** Swaps the waiting bubble with the next one. */
export const swapNext = (s: State): State => (s.over ? s : { ...s, current: s.next, next: s.current });

export interface Tip {
  angle: number;
  /** Swap to the next bubble first. */
  swap: boolean;
}

/**
 * A good shot: the one that pops and drops the most. Failing that, one that lands beside a
 * bubble of its own kind, as high up as it can, and never one that reaches the line.
 */
export function hint(s: State): Tip | null {
  if (s.over) return null;
  let best: Tip | null = null;
  let bestValue = -Infinity;
  const kinds = s.current === s.next ? [s.current] : [s.current, s.next];
  const values = new Map<string, number>();
  for (let deg = -78; deg <= 78; deg += 2) {
    const angle = (deg * Math.PI) / 180;
    const { cell } = trace(s, angle);
    kinds.forEach((kind, swap) => {
      const key = `${kind}:${cell}`;
      let value = values.get(key);
      if (value === undefined) {
        const { popped, dropped } = settle(s.cells, s.shift, cell, kind);
        const row = Math.floor(cell / COLS);
        const friends = neighbors(cell, s.shift).filter((n) => s.cells[n] === kind).length;
        value = popped.length ? 100 + popped.length + 2 * dropped.length : friends * 5 - row;
        if (!popped.length && row === ROWS - 1) value -= 1000;
        values.set(key, value);
      }
      // Prefer not swapping, and straighter shots, when they're as good.
      const adjusted = value - swap * 0.5 - Math.abs(deg) / 1000;
      if (adjusted > bestValue) [bestValue, best] = [adjusted, { angle, swap: swap === 1 }];
    });
  }
  return best;
}

export function isValidState(s: unknown): s is State {
  const st = s as State | null;
  if (!st || (st.shift !== 0 && st.shift !== 1) || !Number.isInteger(st.level) || st.level < 1) return false;
  if (!Number.isInteger(st.score) || st.score < 0 || st.score % POP_POINTS !== 0 || !Number.isInteger(st.misses) || st.misses < 0) return false;
  const kind = (k: unknown) => Number.isInteger(k) && (k as number) >= 0 && (k as number) < KINDS;
  if (!kind(st.current) || !kind(st.next) || typeof st.over !== 'boolean') return false;
  if (!Array.isArray(st.cells) || st.cells.length !== ROWS * COLS) return false;
  const ok = st.cells.every((k, i) => k === -1 || (kind(k) && isSlot(Math.floor(i / COLS), i % COLS, st.shift)));
  if (!ok || !kindsLeft(st.cells).length || floating(st.cells, st.shift).length) return false;
  return st.over === st.cells.slice((ROWS - 1) * COLS).some((k) => k >= 0);
}
