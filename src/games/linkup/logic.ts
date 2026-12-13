// Link Up: join each pair of matching numbers with a line through the squares, across
// and up and down. Lines can't cross or branch, and together they must fill every square.
// Each puzzle is made by drawing one random line that passes through every square (moved
// about at random with "backbite" moves from a back-and-forth start), then cutting it
// into pieces: each piece's two ends become a pair. So it can always be solved, and any
// way of joining the pairs that fills the grid counts. Hint draws a pair's line as it was
// cut. Pure functions: every action returns a new State, or null if it isn't allowed.
import { randomInt, type Rng } from '../../core/random';

export type Level = 'small' | 'medium' | 'large';
export const LEVELS: Record<Level, { label: string; size: number; pairs: number }> = {
  small: { label: 'Small', size: 5, pairs: 5 },
  medium: { label: 'Medium', size: 6, pairs: 6 },
  large: { label: 'Large', size: 7, pairs: 8 },
};

export interface State {
  boardSize: Level;
  size: number;
  /** Each pair's two numbered squares (row * size + column). Pair k shows number k + 1. */
  ends: [number, number][];
  /** Each pair's line so far: squares in order from one of its ends, or [] for none. */
  paths: number[][];
  /** A way to join every pair that fills the grid: the pieces the puzzle was cut from. */
  solution: number[][];
}

export const neighbors = (size: number, cell: number): number[] => {
  const r = Math.floor(cell / size);
  const c = cell % size;
  const out: number[] = [];
  if (r > 0) out.push(cell - size);
  if (r < size - 1) out.push(cell + size);
  if (c > 0) out.push(cell - 1);
  if (c < size - 1) out.push(cell + 1);
  return out;
};
export const touching = (size: number, a: number, b: number): boolean => neighbors(size, a).includes(b);

/** A random line through every square, from a back-and-forth start moved by backbite moves. */
export function fillingLine(size: number, rng: Rng): number[] {
  let line = Array.from({ length: size * size }, (_, i) => {
    const r = Math.floor(i / size);
    const c = i % size;
    return r * size + (r % 2 ? size - 1 - c : c);
  });
  for (let n = 0; n < size * size * 30; n++) {
    // Backbite from one end: step to a neighbor already on the line, and reverse the part after it.
    if (rng() < 0.5) line.reverse();
    const end = line[line.length - 1];
    const options = neighbors(size, end).filter((v) => v !== line[line.length - 2]);
    const v = options[randomInt(options.length, rng)];
    const i = line.indexOf(v);
    line = [...line.slice(0, i + 1), ...line.slice(i + 1).reverse()];
  }
  return line;
}

/** Cuts a line into `pairs` pieces of at least 3 squares each, at random. */
function cut(line: number[], pairs: number, rng: Rng): number[][] {
  const spare = line.length - 3 * pairs;
  // Share the spare squares out at random, then cut after each piece.
  const extra = Array<number>(pairs).fill(0);
  for (let i = 0; i < spare; i++) extra[randomInt(pairs, rng)]++;
  const pieces: number[][] = [];
  let at = 0;
  for (const e of extra) {
    pieces.push(line.slice(at, at + 3 + e));
    at += 3 + e;
  }
  return pieces;
}

export function newGame(level: Level = 'small', rng: Rng = Math.random): State {
  const { size, pairs } = LEVELS[level];
  // Number the pairs in reading order of their first square, so 1 is near the top.
  const solution = cut(fillingLine(size, rng), pairs, rng).sort((a, b) => Math.min(a[0], a.at(-1)!) - Math.min(b[0], b.at(-1)!));
  return { boardSize: level, size, ends: solution.map((p) => [p[0], p.at(-1)!]), paths: solution.map(() => []), solution };
}

/** The pair whose number is on this square, or null. */
export const pairAt = (s: State, cell: number): number | null => {
  const k = s.ends.findIndex(([a, b]) => a === cell || b === cell);
  return k < 0 ? null : k;
};

/** The pair whose line passes through this square, or null. */
export const lineAt = (s: State, cell: number): number | null => {
  const k = s.paths.findIndex((p) => p.includes(cell));
  return k < 0 ? null : k;
};

/** Whether pair k's line joins its two numbers. */
export const isJoined = (s: State, k: number): boolean => {
  const p = s.paths[k];
  return p.length >= 2 && s.ends[k].includes(p[p.length - 1]) && p[p.length - 1] !== p[0];
};

export const joinedCount = (s: State): number => s.ends.filter((_, k) => isJoined(s, k)).length;
export const isFilled = (s: State): boolean => s.paths.reduce((n, p) => n + p.length, 0) === s.size * s.size;
export const isSolved = (s: State): boolean => joinedCount(s) === s.ends.length && isFilled(s);

const withPath = (s: State, k: number, path: number[]): State => ({ ...s, paths: s.paths.map((p, i) => (i === k ? path : p)) });

/**
 * Starts drawing from a square: a number starts its pair's line over; a square on a line
 * cuts the line back to it, to carry on from there. Null for an empty square.
 */
export function begin(s: State, cell: number): { state: State; pair: number } | null {
  if (isSolved(s)) return null;
  const end = pairAt(s, cell);
  if (end !== null) return { state: withPath(s, end, [cell]), pair: end };
  const k = lineAt(s, cell);
  if (k === null) return null;
  return { state: withPath(s, k, s.paths[k].slice(0, s.paths[k].indexOf(cell) + 1)), pair: k };
}

/**
 * Draws pair k's line on into a square next to its end. Going back over the line rubs it
 * out; going into another pair's line cuts that line short. It can't go into another
 * pair's number, or on past its own once joined.
 */
export function extend(s: State, k: number, cell: number): State | null {
  const path = s.paths[k];
  if (isSolved(s) || !path?.length || !touching(s.size, path[path.length - 1], cell)) return null;
  const back = path.indexOf(cell);
  if (back >= 0) return withPath(s, k, path.slice(0, back + 1));
  if (isJoined(s, k)) return null;
  const end = pairAt(s, cell);
  if (end !== null && end !== k) return null;
  let next = s;
  const other = lineAt(s, cell);
  if (other !== null) next = withPath(next, other, s.paths[other].slice(0, s.paths[other].indexOf(cell)));
  return withPath(next, k, [...path, cell]);
}

/** Rubs out every line. */
export const clearAll = (s: State): State => ({ ...s, paths: s.paths.map(() => []) });

/**
 * Draws one pair's line as the puzzle was cut: the first pair not yet joined, or if they
 * all are, the first joined another way. Lines in the way are cut short.
 */
export function hint(s: State): { state: State; pair: number } | null {
  if (isSolved(s)) return null;
  const same = (k: number) => {
    const p = s.paths[k];
    const want = s.solution[k];
    return p.length === want.length && (p.every((c, i) => c === want[i]) || p.every((c, i) => c === want[want.length - 1 - i]));
  };
  const order = [...s.ends.keys()];
  const k = order.find((i) => !isJoined(s, i)) ?? order.find((i) => !same(i))!;
  const want = s.solution[k];
  const paths = s.paths.map((p, i) => {
    if (i === k) return want.slice();
    const hit = p.findIndex((c) => want.includes(c));
    return hit < 0 ? p : p.slice(0, hit);
  });
  return { state: { ...s, paths }, pair: k };
}

/** Whether `line` runs from `from` through touching squares, each once, all inside the grid. */
const isLine = (size: number, line: unknown, from: number): line is number[] =>
  Array.isArray(line) &&
  line[0] === from &&
  line.every((c, i) => Number.isInteger(c) && c >= 0 && c < size * size && (i === 0 || touching(size, line[i - 1], c))) &&
  new Set(line).size === line.length;

export function isValidState(s: unknown): s is State {
  const st = s as State | null;
  if (!st || !(st.boardSize in LEVELS) || st.size !== LEVELS[st.boardSize].size) return false;
  const { size, pairs } = LEVELS[st.boardSize];
  if (!Array.isArray(st.ends) || st.ends.length !== pairs || !Array.isArray(st.paths) || st.paths.length !== pairs || !Array.isArray(st.solution) || st.solution.length !== pairs) return false;
  const numbered = st.ends.flat();
  if (!st.ends.every((e) => Array.isArray(e) && e.length === 2) || new Set(numbered).size !== pairs * 2) return false;
  // The solution joins each pair and fills the grid.
  if (!st.solution.every((line, k) => isLine(size, line, st.ends[k][0]) && line[line.length - 1] === st.ends[k][1])) return false;
  if (new Set(st.solution.flat()).size !== size * size) return false;
  // Lines start at one of their numbers, cross no other number, end when joined, and don't overlap.
  const linesOk = st.paths.every((line, k) => {
    if (Array.isArray(line) && !line.length) return true;
    const [a, b] = st.ends[k];
    if (!isLine(size, line, line[0]) || (line[0] !== a && line[0] !== b)) return false;
    const other = line[0] === a ? b : a;
    return line.every((c, i) => (!numbered.includes(c) || c === line[0] || c === other) && (c !== other || i === line.length - 1));
  });
  return linesOk && new Set(st.paths.flat()).size === st.paths.flat().length;
}
