// Block Puzzle: put pieces on an 8 by 8 board. A row or column that fills up clears. You
// get three pieces at a time, and three more once all three are down. The game ends when
// none of the pieces left fits anywhere. Pieces never fall or turn: you place each one
// where you like, at your own pace. Pure functions: every move returns a new State, or
// null if it isn't allowed.
import { randomInt, type Rng } from '../../core/random';

export const SIZE = 8;
export const TRAY = 3;

/** A piece's squares as [row, column], from its top-left corner. */
export type Shape = readonly (readonly [number, number])[];

const line = (n: number, across: boolean): Shape => Array.from({ length: n }, (_, i) => (across ? ([0, i] as const) : ([i, 0] as const)));
const block = (rows: number, cols: number): Shape => Array.from({ length: rows * cols }, (_, i) => [Math.floor(i / cols), i % cols] as const);

/** Every piece, by name. Each family has its own color (1 to 7). */
export const SHAPES: Record<string, { cells: Shape; color: number }> = {
  dot: { cells: [[0, 0]], color: 1 },
  across2: { cells: line(2, true), color: 2 },
  down2: { cells: line(2, false), color: 2 },
  across3: { cells: line(3, true), color: 3 },
  down3: { cells: line(3, false), color: 3 },
  across4: { cells: line(4, true), color: 4 },
  down4: { cells: line(4, false), color: 4 },
  across5: { cells: line(5, true), color: 5 },
  down5: { cells: line(5, false), color: 5 },
  square2: { cells: block(2, 2), color: 6 },
  square3: { cells: block(3, 3), color: 7 },
  wide: { cells: block(2, 3), color: 1 },
  tall: { cells: block(3, 2), color: 1 },
  cornerA: { cells: [[0, 0], [1, 0], [1, 1]], color: 2 },
  cornerB: { cells: [[0, 0], [0, 1], [1, 0]], color: 2 },
  cornerC: { cells: [[0, 0], [0, 1], [1, 1]], color: 2 },
  cornerD: { cells: [[0, 1], [1, 0], [1, 1]], color: 2 },
  bigA: { cells: [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]], color: 4 },
  bigB: { cells: [[0, 0], [0, 1], [0, 2], [1, 0], [2, 0]], color: 4 },
  bigC: { cells: [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]], color: 4 },
  bigD: { cells: [[0, 2], [1, 2], [2, 2], [2, 1], [2, 0]], color: 4 },
};
export const SHAPE_NAMES = Object.keys(SHAPES);

export interface State {
  /** Row by row: 0 for empty, otherwise the color of the piece that filled it. */
  board: number[];
  /** The pieces to place, by name; null once placed. */
  tray: (string | null)[];
  score: number;
  over: boolean;
}

/** A piece's size in squares: [rows, columns]. */
export function extent(name: string): [number, number] {
  const cells = SHAPES[name].cells;
  return [Math.max(...cells.map(([r]) => r)) + 1, Math.max(...cells.map(([, c]) => c)) + 1];
}

/** Whether a piece fits with its top-left corner at row r, column c. */
export function fits(board: readonly number[], name: string, r: number, c: number): boolean {
  return SHAPES[name].cells.every(([dr, dc]) => {
    const rr = r + dr;
    const cc = c + dc;
    return rr >= 0 && rr < SIZE && cc >= 0 && cc < SIZE && board[rr * SIZE + cc] === 0;
  });
}

/** Every top-left corner where a piece fits. */
export function spots(board: readonly number[], name: string): [number, number][] {
  const out: [number, number][] = [];
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (fits(board, name, r, c)) out.push([r, c]);
  return out;
}

export const fitsAnywhere = (board: readonly number[], name: string): boolean => spots(board, name).length > 0;

/**
 * Where a piece goes when you aim its middle at row r, column c: its top-left corner,
 * moved back onto the board if the piece would hang off an edge.
 */
export function aim(name: string, r: number, c: number): [number, number] {
  const [h, w] = extent(name);
  const clamp = (v: number, size: number) => Math.min(Math.max(v, 0), SIZE - size);
  return [clamp(r - Math.floor((h - 1) / 2), h), clamp(c - Math.floor((w - 1) / 2), w)];
}

/** Points for clearing n lines at once: 10, 30, 60, 100, ... so clearing several together pays. */
export const linePoints = (n: number): number => (10 * n * (n + 1)) / 2;

/** Three pieces, at least one of which fits if any piece could. */
export function deal(board: readonly number[], rng: Rng = Math.random): string[] {
  let tray: string[] = [];
  for (let tries = 0; tries < 20; tries++) {
    tray = Array.from({ length: TRAY }, () => SHAPE_NAMES[randomInt(SHAPE_NAMES.length, rng)]);
    if (tray.some((n) => fitsAnywhere(board, n))) break;
  }
  return tray;
}

export function newGame(rng: Rng = Math.random): State {
  const board = Array<number>(SIZE * SIZE).fill(0);
  return { board, tray: deal(board, rng), score: 0, over: false };
}

/** Which rows and columns are full. */
export function fullLines(board: readonly number[]): { rows: number[]; cols: number[] } {
  const rows: number[] = [];
  const cols: number[] = [];
  for (let i = 0; i < SIZE; i++) {
    if (Array.from({ length: SIZE }, (_, j) => board[i * SIZE + j]).every(Boolean)) rows.push(i);
    if (Array.from({ length: SIZE }, (_, j) => board[j * SIZE + i]).every(Boolean)) cols.push(i);
  }
  return { rows, cols };
}

export interface Placed {
  state: State;
  /** The squares the piece filled, and the squares that cleared. */
  filled: number[];
  cleared: number[];
  lines: number;
}

/**
 * Puts the piece in tray slot `slot` with its top-left corner at row r, column c. Full
 * rows and columns clear, and the tray refills once it's empty.
 */
export function place(s: State, slot: number, r: number, c: number, rng: Rng = Math.random): Placed | null {
  const name = s.tray[slot];
  if (s.over || name == null || !fits(s.board, name, r, c)) return null;
  const board = [...s.board];
  const filled = SHAPES[name].cells.map(([dr, dc]) => (r + dr) * SIZE + c + dc);
  for (const i of filled) board[i] = SHAPES[name].color;
  const { rows, cols } = fullLines(board);
  const cleared = new Set<number>();
  for (const row of rows) for (let j = 0; j < SIZE; j++) cleared.add(row * SIZE + j);
  for (const col of cols) for (let j = 0; j < SIZE; j++) cleared.add(j * SIZE + col);
  for (const i of cleared) board[i] = 0;
  const lines = rows.length + cols.length;
  let tray = s.tray.map((t, i) => (i === slot ? null : t));
  if (tray.every((t) => t === null)) tray = deal(board, rng);
  const over = !tray.some((t) => t !== null && fitsAnywhere(board, t));
  return { state: { board, tray, score: s.score + filled.length + linePoints(lines), over }, filled, cleared: [...cleared].sort((a, b) => a - b), lines };
}

/** How many empty squares have no empty neighbor: lone holes that only a single square fills. */
function loneHoles(board: readonly number[]): number {
  let n = 0;
  for (let i = 0; i < board.length; i++) {
    if (board[i]) continue;
    const r = Math.floor(i / SIZE);
    const c = i % SIZE;
    const open = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].some(([rr, cc]) => rr >= 0 && rr < SIZE && cc >= 0 && cc < SIZE && !board[rr * SIZE + cc]);
    if (!open) n++;
  }
  return n;
}

/**
 * Hint: the placement that clears the most lines, and otherwise keeps the board open,
 * while leaving room for the other pieces in the tray. Null when nothing fits.
 */
export function hint(s: State): { slot: number; r: number; c: number } | null {
  let best: { slot: number; r: number; c: number; score: number } | null = null;
  s.tray.forEach((name, slot) => {
    if (name == null || s.over) return;
    for (const [r, c] of spots(s.board, name)) {
      const done = place({ ...s, over: false }, slot, r, c, () => 0)!;
      const rest = s.tray.filter((t, i) => i !== slot && t !== null) as string[];
      const roomForRest = rest.every((t) => fitsAnywhere(done.state.board, t));
      const empty = done.state.board.filter((v) => !v).length;
      const score = (roomForRest ? 10_000 : 0) + done.lines * 1000 + empty * 10 - loneHoles(done.state.board) * 25 - (r + c) * 0.01;
      if (!best || score > best.score) best = { slot, r, c, score };
    }
  });
  if (!best) return null;
  const { slot, r, c } = best;
  return { slot, r, c };
}

export function isValidState(s: unknown): s is State {
  const st = s as State | null;
  if (!st || !Array.isArray(st.board) || st.board.length !== SIZE * SIZE) return false;
  if (!st.board.every((v) => Number.isInteger(v) && v >= 0 && v <= 7)) return false;
  if (!Array.isArray(st.tray) || st.tray.length !== TRAY || !st.tray.every((t) => t === null || (typeof t === 'string' && Object.hasOwn(SHAPES, t)))) return false;
  if (st.tray.every((t) => t === null)) return false;
  if (!Number.isInteger(st.score) || st.score < 0 || typeof st.over !== 'boolean') return false;
  // No full line is ever left standing, and "over" means just that.
  const { rows, cols } = fullLines(st.board);
  if (rows.length || cols.length) return false;
  return st.over === !st.tray.some((t) => t !== null && fitsAnywhere(st.board, t));
}
