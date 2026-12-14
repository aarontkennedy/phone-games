import { describe, expect, it } from 'vitest';
import { seededRng } from '../../core/random';
import { QUEUE, SIZE, START_LENGTH, isValidState, newGame, tick, turn, type State } from './logic';

const at = (r: number, c: number) => r * SIZE + c;
/** A snake heading right along row 6, head at column `head`, with food far away. */
const snake = (head = 6, length = 3, food = at(0, 0)): State => ({
  snake: Array.from({ length }, (_, i) => at(6, head - i)),
  dir: 'right',
  queued: [],
  food,
  score: length - START_LENGTH,
  end: null,
});

describe('Snake', () => {
  it('starts in the middle, three squares long, heading right, with food somewhere else', () => {
    const s = newGame(seededRng(1));
    expect(s.snake).toEqual([at(6, 6), at(6, 5), at(6, 4)]);
    expect(s.dir).toBe('right');
    expect(s.snake).not.toContain(s.food);
    expect(isValidState(s)).toBe(true);
  });

  it('moves one square a tick, its tail following', () => {
    const s = tick(snake());
    expect(s.snake).toEqual([at(6, 7), at(6, 6), at(6, 5)]);
    expect(s.score).toBe(0);
  });

  it('turns on the next tick, and two quick turns both count', () => {
    let s = turn(snake(), 'up');
    expect(s.snake[0]).toBe(at(6, 6)); // not yet
    s = turn(s, 'left');
    s = tick(s);
    expect(s.snake[0]).toBe(at(5, 6));
    expect(s.dir).toBe('up');
    s = tick(s);
    expect(s.snake[0]).toBe(at(5, 5));
    expect(s.dir).toBe('left');
    expect(s.queued).toEqual([]);
  });

  it('ignores a turn straight back, the way it’s already going, too many turns, and turns once it’s over', () => {
    const s = snake();
    expect(turn(s, 'left')).toBe(s);
    expect(turn(s, 'right')).toBe(s);
    let q = s;
    for (const d of ['up', 'left', 'down', 'right'] as const) q = turn(q, d);
    expect(q.queued).toHaveLength(QUEUE);
    expect(turn({ ...s, end: 'wall' }, 'up').queued).toEqual([]);
    // Up then down is a U-turn in two ticks, which is fine; up then straight back down isn't asked twice.
    expect(turn(turn(s, 'up'), 'down').queued).toEqual(['up']);
  });

  it('eats food to grow and score, and new food appears on an empty square', () => {
    const s = tick(snake(6, 3, at(6, 7)), seededRng(2));
    expect(s.snake).toEqual([at(6, 7), at(6, 6), at(6, 5), at(6, 4)]);
    expect(s.score).toBe(1);
    expect(s.snake).not.toContain(s.food);
    expect(isValidState(s)).toBe(true);
  });

  it('crashes into the wall', () => {
    const s = tick(snake(SIZE - 1));
    expect(s.end).toBe('wall');
    expect(tick(s)).toBe(s); // over is over
    expect(tick(turn(snake(), 'up'), seededRng(1)).end).toBeNull();
    const top: State = { ...snake(), snake: [at(0, 6), at(0, 5), at(0, 4)], dir: 'up', food: at(5, 5) };
    expect(tick(top).end).toBe('wall');
  });

  it('crashes into itself, but may follow its own tail', () => {
    // A long snake in a tight loop: head at (6,6) going down into its own body.
    const body: State = { snake: [at(6, 6), at(6, 7), at(7, 7), at(7, 6), at(7, 5)], dir: 'left', queued: ['down'], food: at(0, 0), score: 2, end: null };
    expect(tick(body).end).toBe('self');
    // A ring of four: the head steps where the tail was, which has just moved on.
    const ring: State = { snake: [at(6, 6), at(6, 7), at(7, 7), at(7, 6)], dir: 'left', queued: ['down'], food: at(0, 0), score: 1, end: null };
    expect(tick(ring).end).toBeNull();
  });

  it('wins by filling the board', () => {
    // Every square but one, in a snaking path, with the food on the last square.
    const path: number[] = [];
    for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) path.push(at(r, r % 2 ? SIZE - 1 - c : c));
    const body = path.slice(0, -1).reverse(); // head at the end of the path, next to the last square
    const s: State = { snake: body, dir: 'right', queued: [], food: path.at(-1)!, score: body.length - START_LENGTH, end: null };
    expect(isValidState(s)).toBe(true);
    const full = tick(s);
    expect(full.end).toBe('full');
    expect(full.food).toBe(-1);
    expect(isValidState(full)).toBe(true);
  });
});

describe('isValidState', () => {
  it('turns away broken saves', () => {
    const s = snake();
    expect(isValidState(s)).toBe(true);
    expect(isValidState(null)).toBe(false);
    expect(isValidState({ ...s, snake: [at(6, 6)] })).toBe(false);
    expect(isValidState({ ...s, snake: [at(6, 6), at(6, 4), at(6, 3)] })).toBe(false); // a gap
    expect(isValidState({ ...s, snake: [at(6, 6), at(6, 5), at(6, 6)] })).toBe(false);
    expect(isValidState({ ...s, snake: [at(6, 6), at(6, 5), -1] })).toBe(false);
    expect(isValidState({ ...s, dir: 'sideways' })).toBe(false);
    expect(isValidState({ ...s, queued: ['up', 'left', 'up'] })).toBe(false);
    expect(isValidState({ ...s, end: 'maybe' })).toBe(false);
    expect(isValidState({ ...s, score: 4 })).toBe(false);
    expect(isValidState({ ...s, food: at(6, 6) })).toBe(false);
    expect(isValidState({ ...s, end: 'full' })).toBe(false);
  });
});
