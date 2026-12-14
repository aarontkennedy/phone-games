// The gems are shuffled only when a chain leaves no swap, which is rare, so this file
// makes every swap report one.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { load, save } from '../../core/storage';
import { makeContainer, track } from '../../test/helpers';
import { STEP_MS, mount } from './index';
import { MOVES, SIZE, type State } from './logic';

vi.mock('./logic', async (original) => {
  const real = await original<typeof import('./logic')>();
  return { ...real, swap: (...args: Parameters<typeof real.swap>) => {
    const turn = real.swap(...args);
    return turn && { ...turn, shuffled: true };
  } };
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Match Three screen, after a shuffle', () => {
  it('says the gems were shuffled, and shows the shuffled board last', () => {
    vi.useFakeTimers();
    const board = Array.from({ length: SIZE * SIZE }, (_, i) => (Math.floor(i / SIZE) * 2 + (i % SIZE)) % 4);
    board[0] = board[1] = board[10] = 5;
    save('matchthree:state', { board, score: 0, moves: MOVES, over: false } satisfies State);
    const container = makeContainer();
    track(mount(container));
    container.querySelector<HTMLElement>('[data-cell="2"]')!.click();
    container.querySelector<HTMLElement>('[data-cell="10"]')!.click();
    expect(container.querySelector('[data-status]')!.textContent).toMatch(/No swap was left, so the gems were shuffled\.$/);
    vi.advanceTimersByTime(STEP_MS * 20);
    const shown = [...container.querySelectorAll('.mt-gem')].map((g) => Number(/mt-k(\d)/.exec(g.getAttribute('class')!)![1]));
    expect(shown).toEqual(load<State>('matchthree:state', null as unknown as State).board);
  });
});
