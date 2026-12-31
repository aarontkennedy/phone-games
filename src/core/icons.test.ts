import { afterEach, describe, expect, it } from 'vitest';
import { NEW_GAME, SETTINGS, showNewButton } from './icons';

describe('a New game button in text', () => {
  afterEach(() => document.body.replaceChildren());

  it('turns {new:Label} into a button that taps the game’s New button', () => {
    let started = 0;
    const newBtn = document.createElement('button');
    newBtn.dataset.new = '';
    newBtn.addEventListener('click', () => started++);
    const el = document.createElement('p');
    document.body.append(newBtn, el);
    el.textContent = 'You win! {new:Play again}';
    showNewButton(el);
    const btn = el.querySelector<HTMLButtonElement>('button.inline-new')!;
    expect(btn.textContent).toBe('Play again');
    expect(btn.querySelector('svg')).not.toBeNull();
    expect(el.textContent).toBe('You win! Play again');
    btn.click();
    expect(started).toBe(1);
  });

  it('does nothing when there’s no New button to tap', () => {
    const el = document.createElement('p');
    document.body.append(el);
    el.textContent = '{new:Play again}';
    showNewButton(el);
    expect(() => el.querySelector<HTMLButtonElement>('button')!.click()).not.toThrow();
  });

  it('leaves other text alone, and never turns it into markup', () => {
    const el = document.createElement('p');
    el.textContent = 'Your turn <b>';
    showNewButton(el);
    expect(el.innerHTML).toBe('Your turn &lt;b&gt;');
    el.textContent = '<i>x</i> & {new:Go}';
    showNewButton(el);
    expect(el.querySelector('i')).toBeNull();
    expect(el.textContent).toBe('<i>x</i> & Go');
  });

  it('labels the Settings and New game icons', () => {
    expect(SETTINGS).toContain('aria-label="Settings"');
    expect(NEW_GAME).toContain('aria-label="New game"');
  });
});
