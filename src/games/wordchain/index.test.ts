import { beforeEach, describe, expect, it, vi } from 'vitest';
import { load, save } from '../../core/storage';
import { answerNewGame, expectStaysFinished, makeContainer, press, track } from '../../test/helpers';
import { AI_DELAY, mount } from './index';
import { GOAL, newGame, type State } from './logic';

function setup(saved: unknown = null) {
  if (saved) save('wordchain:state', saved);
  const container = makeContainer();
  const unmount = track(mount(container));
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => container.querySelector<T>(sel)!;
  const stored = () => load<State>('wordchain:state', null as unknown as State);
  const status = () => $('[data-status]').textContent;
  const key = (l: string) => $(`[data-letter="${l}"]`).click();
  return { container, unmount, $, stored, status, key };
}

/** A game where the computer will add `next`: it's Strong, so this fixes its choice by leaving it no other. */
const at = (o: Partial<State>): State => ({ ...newGame('strong'), ...o });

beforeEach(() => {
  vi.useFakeTimers();
});

describe('Word Chain screen', () => {
  it('you add a letter, then the computer adds one after a pause', () => {
    const { $, status, key, stored } = setup(at({}));
    expect(status()).toMatch(/^Your turn: start the chain with any letter\./);
    expect($('.wc-chain').getAttribute('aria-label')).toBe('No letters yet');
    key('q');
    expect(status()).toBe('The computer is thinking…');
    expect($<HTMLButtonElement>('[data-letter="a"]').disabled).toBe(true);
    key('a'); // not your turn
    expect(stored().chain).toBe('q');
    vi.advanceTimersByTime(AI_DELAY);
    expect(stored().chain).toBe('qu'); // the only letter after Q
    expect(status()).toBe('Your turn: add a letter.');
    expect($('.wc-chain').getAttribute('aria-label')).toBe('The chain: Q U');
  });

  it('says how a round ended, outlines the last letter, and goes on to the next', () => {
    const { $, status, key, stored } = setup(at({ chain: 'tabl', turn: 'you' }));
    key('e');
    expect(status()).toBe('You spelled TABLE, so the computer wins the round.');
    expect($('.wc-tile.last').textContent).toBe('E');
    expect($('[data-computer]').textContent).toBe('1');
    $('[data-next]').click();
    expect(stored().starter).toBe('computer');
    expect(status()).toBe('The computer is thinking…');
    vi.advanceTimersByTime(AI_DELAY);
    expect(stored().chain).toHaveLength(1);
  });

  it('words every kind of ending', () => {
    const dead = setup(at({ chain: 'tab' }));
    dead.key('x');
    expect(dead.status()).toBe('No everyday word starts with TABX, so you lose the round.');
    document.body.replaceChildren();
    // The computer, stuck on a chain where every letter ends the round.
    const lost = setup(at({ chain: 'tabl', turn: 'computer' }));
    vi.advanceTimersByTime(AI_DELAY);
    expect(lost.status()).toMatch(/^(The computer spelled TABLE, so you win the round\.|No everyday word starts with TABL., so the computer loses the round\.)$/);
  });

  it('ends the game at 3 rounds, and stays finished', () => {
    const { $, status, key, stored } = setup(at({ chain: 'tabl', score: { you: 0, computer: GOAL - 1 } }));
    key('e');
    expect(status()).toBe('You spelled TABLE, so the computer wins the round. The computer wins the game 3 to 0.');
    expect($('.overlay h2').textContent).toBe('The computer wins');
    expectStaysFinished(stored);
    document.body.replaceChildren();
    const won = setup(at({ chain: 'tab', score: { you: GOAL - 1, computer: 1 }, turn: 'computer', level: 'easy' }));
    for (let i = 0; i < 20 && won.stored().phase === 'playing'; i++) {
      vi.advanceTimersByTime(AI_DELAY);
      if (won.stored().turn === 'you' && won.stored().phase === 'playing') won.key('x');
    }
    expect(won.stored().phase).not.toBe('playing');
  });

  it('Hint suggests a letter and the word it heads for', () => {
    const { $, status } = setup(at({}));
    $('[data-hint]').click();
    expect(status()).toMatch(/^Hint: add [A-Z], heading for [A-Z]+\. Play it right and the computer has to finish a word\.$/);
    document.body.replaceChildren();
    const losing = setup(at({ chain: 'tabl' }));
    losing.$('[data-hint]').click();
    expect(losing.status()).toBe('Hint: every letter ends the round here. E at least spells a word.');
  });

  it('takes a keyboard too, and changes level from Settings', () => {
    const { $, stored } = setup(at({}));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 't', metaKey: true }));
    expect(stored()).not.toBeNull();
    expect(stored().chain).toBe('');
    press('t');
    expect(stored().chain).toBe('t');
    press('a'); // not your turn
    expect(stored().chain).toBe('t');
    $('[data-level="easy"]').click();
    expect(stored().level).toBe('easy');
  });

  it('asks before New partway through, and ignores a broken save', () => {
    const { $, key, stored } = setup(at({}));
    key('t');
    $('[data-new]').click();
    answerNewGame();
    expect(stored().chain).toBe('');
    document.body.replaceChildren();
    const broken = setup({ chain: 5 });
    broken.unmount();
    expect(broken.stored().chain).toBe('');
  });
});
