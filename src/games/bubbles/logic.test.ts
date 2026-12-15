import { describe, expect, it } from 'vitest';
import { seededRng } from '../../core/random';
import {
  CLEAR_BONUS, COLS, DROP_POINTS, LAUNCH_X, LAUNCH_Y, MAX_AIM, POP_POINTS, R, ROWS, ROW_H, W, aimAt, center, floating, hint, isSlot, isValidState, kindsFor,
  neighbors, newGame, rowEvery, settle, shoot, startRows, swapNext, trace, type State,
} from './logic';

/** A board with the given bubbles: [place, kind] pairs. */
function board(bubbles: [number, number][], extra: Partial<State> = {}): State {
  const cells = Array<number>(ROWS * COLS).fill(-1);
  for (const [i, k] of bubbles) cells[i] = k;
  return { cells, shift: 0, current: 0, next: 0, level: 1, score: 0, misses: 0, over: false, ...extra };
}

const rng = seededRng(1);

describe('Bubble Shooter board', () => {
  it('has offset rows: every other row is indented half a bubble and one shorter', () => {
    expect(isSlot(0, COLS - 1, 0)).toBe(true);
    expect(isSlot(1, COLS - 1, 0)).toBe(false);
    expect(isSlot(1, COLS - 1, 1)).toBe(true); // shifted the other way
    expect(isSlot(-1, 0, 0)).toBe(false);
    expect(isSlot(ROWS, 0, 0)).toBe(false);
    expect(center(0, 0)).toEqual([R, R]);
    expect(center(COLS, 0)).toEqual([2 * R, R + ROW_H]);
    expect(center(COLS, 1)).toEqual([R, R + ROW_H]);
  });

  it('knows which places touch', () => {
    expect(neighbors(0, 0).sort((a, b) => a - b)).toEqual([1, COLS]);
    // Row 1 is indented: it touches the places above and below it, and one to the right.
    expect(neighbors(COLS + 3, 0).sort((a, b) => a - b)).toEqual([3, 4, COLS + 2, COLS + 4, 2 * COLS + 3, 2 * COLS + 4]);
    // Row 2 isn't: it touches one to the left.
    expect(neighbors(2 * COLS + 3, 0).sort((a, b) => a - b)).toEqual([COLS + 2, COLS + 3, 2 * COLS + 2, 2 * COLS + 4, 3 * COLS + 2, 3 * COLS + 3]);
    expect(neighbors(2 * COLS + COLS - 1, 0)).not.toContain(COLS + COLS - 1); // not a place
  });

  it('starts with full rows, more of them and more kinds on later levels', () => {
    const s = newGame(seededRng(3));
    const rows = new Set(s.cells.flatMap((k, i) => (k >= 0 ? [Math.floor(i / COLS)] : [])));
    expect(rows.size).toBe(startRows(1));
    expect(new Set(s.cells.filter((k) => k >= 0)).size).toBeLessThanOrEqual(kindsFor(1));
    expect(s.cells).toContain(s.current);
    expect(s.cells).toContain(s.next);
    expect(isValidState(s)).toBe(true);
    expect(startRows(2)).toBeGreaterThan(startRows(1));
    expect(startRows(20)).toBe(8);
    expect(kindsFor(20)).toBe(6);
    expect(rowEvery(1)).toBeGreaterThan(rowEvery(4));
    expect(rowEvery(20)).toBe(3);
  });

  it('finds bubbles left hanging from nothing', () => {
    const s = board([[0, 1], [COLS, 1], [3 * COLS + 2, 2]]);
    expect(floating(s.cells, 0)).toEqual([3 * COLS + 2]);
  });
});

describe('Bubble Shooter aim and flight', () => {
  it('aims at a point, never flatter than the steepest aim', () => {
    expect(aimAt(LAUNCH_X, 0)).toBe(0);
    expect(aimAt(LAUNCH_X + 100, LAUNCH_Y - 100)).toBeCloseTo(Math.PI / 4);
    expect(aimAt(0, LAUNCH_Y)).toBe(-MAX_AIM); // below the shooter counts as just above it
  });

  it('flies straight to the top when nothing is in the way, and sticks there', () => {
    const s = board([[0, 1]]);
    const { path, cell } = trace(s, 0);
    expect(path[0]).toEqual([LAUNCH_X, LAUNCH_Y]);
    expect(path).toHaveLength(2);
    expect(Math.floor(cell / COLS)).toBe(0);
    expect(Math.abs(center(cell, 0)[0] - LAUNCH_X)).toBe(R);
  });

  it('bounces off the side walls', () => {
    const s = board([[0, 1]]);
    const { path } = trace(s, -1.3);
    expect(path.length).toBeGreaterThan(2);
    expect(path[1][0]).toBeCloseTo(R, 0);
    expect(path.slice(1, -1).every(([x]) => Math.abs(x - R) < 1 || Math.abs(x - (W - R)) < 1)).toBe(true);
  });

  it('stops against the first bubble it meets and sticks beside it', () => {
    const s = board([[3, 2], [4, 2]]);
    expect(trace(s, 0).cell).toBe(COLS + 3); // under both, in the indented row
  });
});

describe('Bubble Shooter popping', () => {
  it('three of a kind pop, and what hung from them falls', () => {
    // Two blues at the top, a green hanging from one of them, and a red elsewhere.
    const s = board([[3, 1], [4, 1], [COLS + 4, 2], [0, 0]], { current: 1, next: 0 });
    const shot = shoot(s, 0, rng)!;
    expect(shot.cell).toBe(COLS + 3);
    expect(shot.popped).toEqual([3, 4, COLS + 3]);
    expect(shot.dropped).toEqual([COLS + 4]);
    expect(shot.state.score).toBe(3 * POP_POINTS + DROP_POINTS);
    expect(shot.state.cells.filter((k) => k >= 0)).toEqual([0]);
    expect(shot.state.misses).toBe(0);
    expect(shot.state.current).toBe(0); // the next bubble, still on the board
    expect(isValidState(shot.state)).toBe(true);
  });

  it('two of a kind just stick, and count as a miss', () => {
    const s = board([[3, 1], [4, 2], [0, 0]], { current: 1, next: 2 });
    const shot = shoot(s, 0, rng)!;
    expect(shot.popped).toEqual([]);
    expect(shot.state.cells[COLS + 3]).toBe(1);
    expect(shot.state.misses).toBe(1);
    expect(settle(s.cells, 0, COLS + 3, 1).popped).toEqual([]);
  });

  it('a kind no longer on the board is never next', () => {
    const s = board([[3, 1], [4, 1], [0, 0]], { current: 1, next: 1 });
    const shot = shoot(s, 0, rng)!;
    expect(shot.state.current).toBe(0);
    expect(shot.state.next).toBe(0);
  });

  it('too many misses bring a new row down from the top', () => {
    const s = board([[0, 0], [1, 1], [2, 0]], { current: 1, next: 1, misses: rowEvery(1) - 1, score: 30 });
    const shot = shoot(s, 0, rng)!;
    expect(shot.added).toBe(true);
    expect(shot.state.shift).toBe(1);
    expect(shot.state.misses).toBe(0);
    // The old bubbles are a row down, and the top row is full.
    expect(shot.state.cells.slice(COLS, COLS + 3)).toEqual([0, 1, 0]);
    expect(shot.state.cells.slice(0, COLS - 1).every((k) => k === 0 || k === 1)).toBe(true);
    expect(shot.state.cells[COLS - 1]).toBe(-1); // the top row is now the indented one
    expect(isValidState(shot.state)).toBe(true);
  });

  it('clearing the board scores a bonus and starts the next level', () => {
    const s = board([[3, 1], [4, 1]], { current: 1, next: 1, score: 40 });
    const shot = shoot(s, 0, rng)!;
    expect(shot.cleared).toBe(true);
    expect(shot.state.level).toBe(2);
    expect(shot.state.score).toBe(40 + 3 * POP_POINTS + CLEAR_BONUS);
    expect(isValidState(shot.state)).toBe(true);
  });

  it('a bubble reaching the last row ends the game', () => {
    // A column of alternating kinds hanging down to just above the line.
    const bubbles: [number, number][] = [];
    for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < COLS; c++) if (isSlot(r, c, 0)) bubbles.push([r * COLS + c, (r + c) % 2]);
    const s = board(bubbles, { current: 2, next: 2 });
    const shot = shoot(s, 0, rng)!;
    expect(Math.floor(shot.cell / COLS)).toBe(ROWS - 1);
    expect(shot.state.over).toBe(true);
    expect(isValidState(shot.state)).toBe(true);
    expect(shoot(shot.state, 0, rng)).toBeNull();
    expect(swapNext(shot.state)).toBe(shot.state);
    expect(hint(shot.state)).toBeNull();
  });

  it('a nearly full board brings no new row: the miss that fills it ends the game instead', () => {
    const bubbles: [number, number][] = [];
    for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < COLS; c++) if (isSlot(r, c, 0)) bubbles.push([r * COLS + c, (r + c) % 2]);
    const s = board(bubbles, { current: 2, next: 2, misses: rowEvery(1) - 1 });
    const shot = shoot(s, 0, rng)!;
    expect(shot.added).toBe(false);
    expect(shot.state.over).toBe(true);
  });

  it('swaps the waiting bubble for the next one', () => {
    const s = board([[0, 0]], { current: 2, next: 3 });
    expect(swapNext(s)).toMatchObject({ current: 3, next: 2 });
  });
});

describe('Bubble Shooter Hint', () => {
  it('aims where the bubble pops the most', () => {
    const s = board([[3, 1], [4, 1], [0, 0]], { current: 1, next: 0 });
    const tip = hint(s)!;
    expect(tip.swap).toBe(false);
    expect(shoot(s, tip.angle, rng)!.popped.length).toBe(3);
  });

  it('says to swap when only the next bubble pops', () => {
    const s = board([[3, 1], [4, 1], [0, 2]], { current: 2, next: 1 });
    const tip = hint(s)!;
    expect(tip.swap).toBe(true);
    expect(shoot(swapNext(s), tip.angle, rng)!.popped.length).toBe(3);
  });

  it('with nothing to pop, puts the bubble beside its own kind', () => {
    const s = board([[0, 1], [7, 2]], { current: 2, next: 2 });
    const { cell } = trace(s, hint(s)!.angle);
    expect(neighbors(cell, 0)).toContain(7);
  });
});

describe('Bubble Shooter saved games', () => {
  it('accepts a real game, and survives saving', () => {
    const s = newGame(seededRng(4));
    expect(isValidState(JSON.parse(JSON.stringify(s)))).toBe(true);
  });

  it.each([
    ['nothing', null],
    ['a bad shift', { shift: 2 }],
    ['a bad level', { level: 0 }],
    ['a bad score', { score: 15 }],
    ['negative misses', { misses: -1 }],
    ['a bad bubble to shoot', { current: 9 }],
    ['a bad next bubble', { next: -1 }],
    ['no over flag', { over: 'no' }],
    ['a short board', { cells: [0] }],
    ['an empty board', { cells: Array(ROWS * COLS).fill(-1) }],
    ['a bubble in no place', { cells: Object.assign(Array(ROWS * COLS).fill(-1), { 0: 1, [COLS + COLS - 1]: 1 }) }],
    ['a floating bubble', { cells: Object.assign(Array(ROWS * COLS).fill(-1), { 0: 1, [4 * COLS]: 1 }) }],
    ['over with nothing at the line', { over: true }],
  ])('rejects %s', (_, change) => {
    expect(isValidState(change === null ? null : { ...newGame(seededRng(5)), ...change })).toBe(false);
  });
});
