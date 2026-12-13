import type { State } from './logic';

/**
 * A small puzzle, laid out like this (pair numbers; lines run as the solution draws them):
 *
 *   1 . 1 2 .      1: 0 5 6 1 2   (down, right, up, right)
 *   . . 2 . .      2: 3 4 9 8 7   (right, down, left, left)
 *   3 . . . 3      3: row 3, left to right
 *   4 . . . 4      4: row 4, right to left
 *   5 . . . 5      5: row 5, left to right
 *
 * Pair 1 can also be joined straight across (0 1 2), which joins it but leaves 5 and 6
 * empty: joined, but not solved.
 */
export function puzzle(paths: number[][] = [[], [], [], [], []]): State {
  const solution = [
    [0, 5, 6, 1, 2],
    [3, 4, 9, 8, 7],
    [10, 11, 12, 13, 14],
    [19, 18, 17, 16, 15],
    [20, 21, 22, 23, 24],
  ];
  return { boardSize: 'small', size: 5, ends: solution.map((p) => [p[0], p[p.length - 1]]), paths, solution };
}

/** Every pair drawn as the solution has it. */
export const solvedLines = (): number[][] => puzzle().solution.map((p) => p.slice());
