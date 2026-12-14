// Match Three: swap two gems side by side to line up three or more of a kind, across or
// down. They clear, the gems above fall into the gaps, and new ones drop in from the top,
// which can line up more (a chain, worth more). Each swap must make a line. You have 30
// swaps a game: score as much as you can. If no swap would make a line, the gems are
// shuffled. Pure functions: every move returns a new State, or null if it isn't allowed.
import { randomInt, shuffle, type Rng } from '../../core/random';

export const SIZE = 8;
export const KINDS = 6;
export const MOVES = 30;
/** Points for each gem cleared, times the chain step (1 for the swap's own line, 2 for the next, ...). */
export const GEM_POINTS = 10;

export interface State {
  /** Row by row, each gem's kind (0 to 5). */
  board: number[];
  score: number;
  /** Swaps left. */
  moves: number;
  over: boolean;
}

export const neighbors = (a: number, b: number): boolean => {
  const [ra, ca, rb, cb] = [Math.floor(a / SIZE), a % SIZE, Math.floor(b / SIZE), b % SIZE];
  return Math.abs(ra - rb) + Math.abs(ca - cb) === 1;
};

/** Every gem in a line of three or more of a kind. */
export function matches(board: readonly number[]): Set<number> {
  const out = new Set<number>();
  const scan = (at: (i: number, j: number) => number) => {
    for (let i = 0; i < SIZE; i++) {
      let start = 0;
      for (let j = 1; j <= SIZE; j++) {
        if (j < SIZE && board[at(i, j)] === board[at(i, start)]) continue;
        if (j - start >= 3) for (let k = start; k < j; k++) out.add(at(i, k));
        start = j;
      }
    }
  };
  scan((r, c) => r * SIZE + c);
  scan((c, r) => r * SIZE + c);
  return out;
}

const swapped = (board: readonly number[], a: number, b: number) => {
  const next = [...board];
  [next[a], next[b]] = [next[b], next[a]];
  return next;
};

/** Every swap that makes a line, each as [a, b] with a < b. */
export function possibleSwaps(board: readonly number[]): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < board.length; i++) {
    for (const j of [i + 1, i + SIZE]) {
      if (j >= board.length || !neighbors(i, j) || board[i] === board[j]) continue;
      if (matches(swapped(board, i, j)).size) out.push([i, j]);
    }
  }
  return out;
}

/** A full board with no lines and at least one swap. */
function freshBoard(rng: Rng): number[] {
  for (;;) {
    const board: number[] = [];
    for (let i = 0; i < SIZE * SIZE; i++) {
      const r = Math.floor(i / SIZE);
      const c = i % SIZE;
      const banned = new Set<number>();
      if (c >= 2 && board[i - 1] === board[i - 2]) banned.add(board[i - 1]);
      if (r >= 2 && board[i - SIZE] === board[i - 2 * SIZE]) banned.add(board[i - SIZE]);
      const allowed = Array.from({ length: KINDS }, (_, k) => k).filter((k) => !banned.has(k));
      board.push(allowed[randomInt(allowed.length, rng)]);
    }
    if (possibleSwaps(board).length) return board;
  }
}

export function newGame(rng: Rng = Math.random): State {
  return { board: freshBoard(rng), score: 0, moves: MOVES, over: false };
}

/** One step of a chain: the gems that cleared, and the board once the rest have fallen. */
export interface ChainStep {
  cleared: number[];
  board: number[];
}

export interface Turn {
  state: State;
  /** The board just after the swap, then each step of the chain. */
  swapped: number[];
  steps: ChainStep[];
  /** Whether the gems had to be shuffled afterwards, because no swap made a line. */
  shuffled: boolean;
}

/** The same gems in a new order, with no lines and at least one swap. */
function reshuffle(board: readonly number[], rng: Rng): number[] {
  for (let tries = 0; tries < 200; tries++) {
    const next = shuffle(board, rng);
    if (!matches(next).size && possibleSwaps(next).length) return next;
  }
  return freshBoard(rng); // gems this few kinds of can't fail to shuffle, but just in case
}

/** Swaps gems a and b, then clears lines and lets gems fall until nothing more lines up. */
export function swap(s: State, a: number, b: number, rng: Rng = Math.random): Turn | null {
  if (s.over || !neighbors(a, b)) return null;
  let board = swapped(s.board, a, b);
  if (!matches(board).size) return null;
  const first = board;
  const steps: ChainStep[] = [];
  let score = s.score;
  for (let chain = 1; ; chain++) {
    const found = matches(board);
    if (!found.size) break;
    score += found.size * GEM_POINTS * chain;
    const next = [...board];
    for (let c = 0; c < SIZE; c++) {
      const kept: number[] = [];
      for (let r = SIZE - 1; r >= 0; r--) if (!found.has(r * SIZE + c)) kept.push(board[r * SIZE + c]);
      for (let r = SIZE - 1, k = 0; r >= 0; r--, k++) next[r * SIZE + c] = k < kept.length ? kept[k] : randomInt(KINDS, rng);
    }
    steps.push({ cleared: [...found].sort((x, y) => x - y), board: next });
    board = next;
  }
  const shuffled = !possibleSwaps(board).length;
  if (shuffled) board = reshuffle(board, rng);
  const moves = s.moves - 1;
  return { state: { board, score, moves, over: moves === 0 }, swapped: first, steps, shuffled };
}

/** Hint: the swap that clears the most gems at once (ties go to the lowest on the board). */
export function hint(s: State): [number, number] | null {
  if (s.over) return null;
  let best: [number, number] | null = null;
  let most = 0;
  for (const [a, b] of possibleSwaps(s.board)) {
    const n = matches(swapped(s.board, a, b)).size;
    if (n > most || (n === most && best && Math.max(a, b) > Math.max(...best))) {
      best = [a, b];
      most = n;
    }
  }
  return best;
}

export function isValidState(s: unknown): s is State {
  const st = s as State | null;
  if (!st || !Array.isArray(st.board) || st.board.length !== SIZE * SIZE) return false;
  if (!st.board.every((v) => Number.isInteger(v) && v >= 0 && v < KINDS)) return false;
  if (!Number.isInteger(st.score) || st.score < 0 || st.score % GEM_POINTS !== 0) return false;
  if (!Number.isInteger(st.moves) || st.moves < 0 || st.moves > MOVES || st.over !== (st.moves === 0)) return false;
  return !matches(st.board).size && possibleSwaps(st.board).length > 0;
}
