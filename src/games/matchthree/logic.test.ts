import { describe, expect, it } from 'vitest';
import { seededRng } from '../../core/random';
import { GEM_POINTS, KINDS, MOVES, SIZE, hint, isValidState, matches, neighbors, newGame, possibleSwaps, swap, type State } from './logic';

/** A board from 8 rows of digits (gem kinds). */
const boardOf = (...rows: string[]) => rows.join('').split('').map(Number);

/** A board with no lines: kinds in a repeating diagonal pattern, so no three in a row match. */
const calm = () => Array.from({ length: SIZE * SIZE }, (_, i) => (Math.floor(i / SIZE) * 2 + (i % SIZE)) % 4);

describe('Match Three lines', () => {
  it('finds lines of three or more, across and down', () => {
    const board = boardOf(
      '00012345',
      '12345012',
      '23450123',
      '34501234',
      '45012345',
      '40123450',
      '41234501',
      '42345012',
    );
    expect([...matches(board)].sort((a, b) => a - b)).toEqual([0, 1, 2, 32, 40, 48, 56]);
    expect(matches(calm()).size).toBe(0);
  });

  it('knows which gems are side by side', () => {
    expect(neighbors(0, 1)).toBe(true);
    expect(neighbors(0, 8)).toBe(true);
    expect(neighbors(7, 8)).toBe(false); // the end of one row and the start of the next
    expect(neighbors(0, 9)).toBe(false);
    expect(neighbors(3, 3)).toBe(false);
  });

  it('lists the swaps that make a line', () => {
    const board = calm();
    expect(possibleSwaps(board)).toEqual([]);
    const b = [...board];
    b[0] = 5;
    b[1] = 5;
    b[10] = 5; // row 1, column 2: swapping it with row 0, column 2 makes 5 5 5
    expect(possibleSwaps(b)).toContainEqual([2, 10]);
    for (const [x, y] of possibleSwaps(b)) expect(x).toBeLessThan(y);
  });
});

describe('Match Three play', () => {
  it('starts with a full board, no lines, a swap to make, and 30 swaps', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = newGame(seededRng(seed));
      expect(s.board).toHaveLength(SIZE * SIZE);
      expect(s.board.every((v) => v >= 0 && v < KINDS)).toBe(true);
      expect(matches(s.board).size).toBe(0);
      expect(possibleSwaps(s.board).length).toBeGreaterThan(0);
      expect(s.moves).toBe(MOVES);
      expect(isValidState(s)).toBe(true);
    }
  });

  it('a swap that makes a line clears it, drops the gems above, and fills from the top', () => {
    const board = calm();
    board[0] = 5;
    board[1] = 5;
    board[10] = 5;
    const s: State = { board, score: 0, moves: 5, over: false };
    const turn = swap(s, 2, 10, seededRng(1))!;
    expect(turn.swapped[2]).toBe(5);
    expect(turn.steps[0].cleared).toEqual([0, 1, 2]);
    // The top row was cleared, so nothing falls: only new gems come in, and the rest stay.
    expect(turn.steps[0].board.slice(8)).toEqual([...board.slice(8, 10), board[2], ...board.slice(11)]);
    expect(turn.state.score).toBeGreaterThanOrEqual(3 * GEM_POINTS);
    expect(turn.state.moves).toBe(4);
    expect(matches(turn.state.board).size).toBe(0);
  });

  it('gems above a cleared line fall down into the gap', () => {
    const board = calm();
    // Row 2 gets a line of 5s across columns 0 to 2 after swapping (2, 2) with (3, 2).
    board[16] = 5;
    board[17] = 5;
    board[26] = 5;
    const s: State = { board, score: 0, moves: 5, over: false };
    const turn = swap(s, 18, 26, seededRng(4))!;
    const after = turn.steps[0].board;
    // Column 0: the two gems above row 2 moved down one.
    expect(after[16]).toBe(board[8]);
    expect(after[8]).toBe(board[0]);
  });

  it('chains score more: each gem is worth 10 times the step of the chain', () => {
    let found = false;
    for (let seed = 1; seed < 400 && !found; seed++) {
      const rng = seededRng(seed);
      const s = newGame(rng);
      const [a, b] = possibleSwaps(s.board)[0];
      const turn = swap(s, a, b, rng)!;
      if (turn.steps.length < 2) continue;
      found = true;
      const expected = turn.steps.reduce((sum, step, i) => sum + step.cleared.length * GEM_POINTS * (i + 1), 0);
      expect(turn.state.score).toBe(expected);
    }
    expect(found).toBe(true);
  });

  it('turns away swaps that make no line, gems not side by side, and a finished game', () => {
    const s: State = { board: calm(), score: 0, moves: 5, over: false };
    expect(swap(s, 0, 1)).toBeNull();
    expect(swap(s, 0, 2)).toBeNull();
    expect(swap(s, 7, 8)).toBeNull();
    const ok = calm();
    ok[0] = 5;
    ok[1] = 5;
    ok[10] = 5;
    expect(swap({ board: ok, score: 0, moves: 0, over: true }, 2, 10)).toBeNull();
  });

  it('ends after the last swap', () => {
    const board = calm();
    board[0] = 5;
    board[1] = 5;
    board[10] = 5;
    const turn = swap({ board, score: 0, moves: 1, over: false }, 2, 10, seededRng(2))!;
    expect(turn.state.moves).toBe(0);
    expect(turn.state.over).toBe(true);
  });

  it('shuffles the gems when no swap would make a line', () => {
    // Each row runs through all six kinds and each column swaps between two, so no swap makes a line.
    const dead = Array.from({ length: SIZE * SIZE }, (_, i) => ((i % SIZE) + 3 * Math.floor(i / SIZE)) % KINDS);
    expect(matches(dead).size).toBe(0);
    expect(possibleSwaps(dead)).toEqual([]);
    // One swap from three of a kind at the top of the first column; the gems that fall in make the dead board.
    const x = 1;
    const board = [...dead];
    board[0] = x;
    board[SIZE] = x;
    board[2 * SIZE] = dead[3 * SIZE];
    board[3 * SIZE] = x;
    const falling = [dead[2 * SIZE], dead[SIZE], dead[0]].map((k) => (k + 0.5) / KINDS);
    const after = seededRng(1);
    const rng = () => falling.shift() ?? after();
    const turn = swap({ board, score: 0, moves: MOVES, over: false }, 2 * SIZE, 3 * SIZE, rng)!;
    expect(turn.steps.at(-1)!.board).toEqual(dead);
    expect(turn.shuffled).toBe(true);
    const count = (b: number[]) => Array.from({ length: KINDS }, (_, k) => b.filter((v) => v === k).length);
    expect(count(turn.state.board)).toEqual(count(dead)); // the same gems
    expect(matches(turn.state.board).size).toBe(0);
    expect(possibleSwaps(turn.state.board).length).toBeGreaterThan(0);
  });
});

describe('Match Three Hint', () => {
  it('picks the swap that clears the most', () => {
    const board = calm();
    // A swap that makes three, and one that makes four.
    board[0] = 5;
    board[1] = 5;
    board[10] = 5;
    board[48] = 4;
    board[49] = 4;
    board[51] = 4;
    board[58] = 4; // row 7, column 2: swapping it up makes 4 4 4 4 in row 6
    const h = hint({ board, score: 0, moves: 5, over: false })!;
    expect(h).toEqual([50, 58]);
    expect(hint({ board, score: 0, moves: 0, over: true })).toBeNull();
  });
});

describe('isValidState', () => {
  it('turns away broken saves', () => {
    const s = newGame(seededRng(3));
    expect(isValidState(s)).toBe(true);
    expect(isValidState(null)).toBe(false);
    expect(isValidState({ ...s, board: s.board.slice(1) })).toBe(false);
    expect(isValidState({ ...s, board: s.board.map((v, i) => (i ? v : 9)) })).toBe(false);
    expect(isValidState({ ...s, score: 15 })).toBe(false);
    expect(isValidState({ ...s, moves: 31 })).toBe(false);
    expect(isValidState({ ...s, over: true })).toBe(false);
    expect(isValidState({ ...s, board: calm() })).toBe(false); // no swap to make
    const line = calm();
    line[0] = line[1] = line[2] = 5;
    expect(isValidState({ ...s, board: line })).toBe(false); // a line left standing
  });
});
