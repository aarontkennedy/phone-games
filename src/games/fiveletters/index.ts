import { ERASE_ICON } from '../../core/icons';
import { load, save } from '../../core/storage';
import { confirmNew } from '../../core/ui';
import { GUESSES, LENGTH, erase, hint, isOver, isValidState, isWon, letterMarks, marks, newRound, submit, type, useHint, whyNot, type Mark, type State } from './logic';
import './style.css';

const STATE_KEY = 'fiveletters:state';
const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const SAID: Record<Mark, string> = { right: 'in the right place', near: 'in the word, somewhere else', out: 'not in the word' };

export function mount(container: HTMLElement): () => void {
  const saved = load<unknown>(STATE_KEY, null);
  let state: State = isValidState(saved) ? saved : newRound();
  /** What went wrong with the last try, or what Hint said, until the next change. */
  let note = '';

  container.innerHTML = `
    <div class="screen fl">
      <div class="stats">
        <div class="stat"><small>Won</small><b data-won></b></div>
        <button class="btn" data-new>New</button>
        <div class="stat"><small>Streak</small><b data-streak></b></div>
      </div>
      <div class="board-frame fl-board" data-board></div>
      <p class="status-line" data-status aria-live="polite"></p>
      <div class="controls">
        <div class="fl-keys" data-keys></div>
      </div>
    </div>`;

  const boardEl = container.querySelector<HTMLElement>('[data-board]')!;
  const keysEl = container.querySelector<HTMLElement>('[data-keys]')!;
  const statusEl = container.querySelector<HTMLElement>('[data-status]')!;

  function update(next: State | null, said = '') {
    if (!next) return;
    state = next;
    note = said;
    save(STATE_KEY, state);
    render();
  }

  const tile = (letter: string, mark: Mark | '') => `<span class="fl-tile${mark ? ` ${mark}` : letter ? ' typed' : ''}">${letter.toUpperCase()}</span>`;

  function render() {
    const over = isOver(state);
    const rows = Array.from({ length: GUESSES }, (_, r) => {
      const g = state.guesses[r];
      if (g) {
        const m = marks(state.answer, g);
        const said = [...g].map((l, i) => `${l.toUpperCase()} ${SAID[m[i]]}`).join(', ');
        return `<li class="fl-row" aria-label="Guess ${r + 1}: ${said}.">${[...g].map((l, i) => tile(l, m[i])).join('')}</li>`;
      }
      const typing = r === state.guesses.length && !over;
      const letters = typing ? state.current.padEnd(LENGTH, ' ') : ' '.repeat(LENGTH);
      const label = typing ? `Your guess: ${state.current ? state.current.toUpperCase().split('').join(' ') : 'empty'}` : '';
      return `<li class="fl-row${typing ? ' current' : ''}"${typing ? ` aria-label="${label}"` : ' aria-hidden="true"'}>${[...letters].map((l) => tile(l.trim(), '')).join('')}</li>`;
    }).join('');
    boardEl.innerHTML = `<ol class="fl-rows">${rows}</ol>`;

    const known = letterMarks(state);
    const key = (l: string) => {
      const m = known.get(l);
      const label = m ? `${l.toUpperCase()}, ${SAID[m]}` : l.toUpperCase();
      return `<button class="btn secondary fl-key${m ? ` ${m}` : ''}" data-letter="${l}" aria-label="${label}"${over ? ' disabled' : ''}>${l.toUpperCase()}</button>`;
    };
    keysEl.innerHTML = over
      ? '<button class="btn fl-next" data-next>Next word</button>'
      : `<div class="fl-keyrow">${[...ROWS[0]].map(key).join('')}</div>
        <div class="fl-keyrow">${[...ROWS[1]].map(key).join('')}<button class="btn secondary fl-key fl-wide" data-erase aria-label="Erase">${ERASE_ICON}</button></div>
        <div class="fl-keyrow"><button class="btn secondary fl-key fl-word" data-hint>Hint</button>${[...ROWS[2]].map(key).join('')}<button class="btn fl-key fl-word" data-enter>Enter</button></div>`;

    container.querySelector('[data-won]')!.textContent = String(state.stats.won);
    container.querySelector('[data-streak]')!.textContent = String(state.stats.streak);
    statusEl.textContent = statusText();
  }

  function statusText(): string {
    const n = state.guesses.length;
    if (isWon(state)) return `You found ${state.answer.toUpperCase()} in ${n} guess${n === 1 ? '' : 'es'}!`;
    if (isOver(state)) return `Out of guesses. The word was ${state.answer.toUpperCase()}.`;
    if (note) return note;
    if (!n) return `Guess the hidden ${LENGTH}-letter word in ${GUESSES} tries. Type a word and tap Enter.`;
    const left = GUESSES - n;
    return `${left} guess${left === 1 ? '' : 'es'} left.`;
  }

  function next() {
    update(newRound(state.stats));
  }

  function enter() {
    const why = whyNot(state);
    if (why) {
      note = why;
      return render();
    }
    update(submit(state));
  }

  function press(letter: string) {
    update(type(state, letter));
  }

  keysEl.addEventListener('click', (e) => {
    const el = (e.target as Element).closest<HTMLElement>('button');
    if (!el) return;
    if (el.dataset.letter) press(el.dataset.letter);
    else if (el.hasAttribute('data-erase')) update(erase(state));
    else if (el.hasAttribute('data-enter')) enter();
    else if (el.hasAttribute('data-next')) next();
    else if (el.hasAttribute('data-hint')) {
      const h = hint(state)!;
      const why =
        state.guesses.length === 0
          ? `Hint: any of ${h.left} words could be it. ${h.word.toUpperCase()} is a strong start. Tap Enter to try it.`
          : h.left === 1
            ? `Hint: only one everyday word fits your marks: ${h.word.toUpperCase()}. Tap Enter.`
            : `Hint: ${h.left} everyday words fit your marks. ${h.word.toUpperCase()} narrows them down the most. Tap Enter to try it.`;
      update(useHint(state), why);
    }
  });
  // A keyboard works too.
  const onKey = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('.confirm, [data-settings]:not([hidden])')) return;
    // Enter on a focused button presses that button instead.
    if (e.key === 'Enter' && !(e.target as Element | null)?.closest?.('button')) enter();
    else if (e.key === 'Backspace') update(erase(state));
    else if (/^[a-z]$/i.test(e.key)) press(e.key);
  };
  window.addEventListener('keydown', onKey);
  // A word partway through: New asks first (docs/DESIGN.md, "Screen layout").
  container.querySelector('[data-new]')!.addEventListener('click', () => confirmNew(state.guesses.length > 0 && !isOver(state), next));

  render();

  return () => {
    window.removeEventListener('keydown', onKey);
    save(STATE_KEY, state);
    container.replaceChildren();
  };
}
