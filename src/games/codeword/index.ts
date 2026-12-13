import { ERASE_ICON } from '../../core/icons';
import { load, save } from '../../core/storage';
import { confirmNew, hideOverlay, showOverlay } from '../../core/ui';
import { SIZE, assign, clear, hint, isSolved, isValidState, letterAt, newGame, usedNumbers, type State } from './logic';
import './style.css';

const STATE_KEY = 'codeword:state';
const SOLVED_KEY = 'codeword:solved';
const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

export function mount(container: HTMLElement): () => void {
  const saved = load<unknown>(STATE_KEY, null);
  let state: State = isValidState(saved) ? saved : newGame();
  let solved = load<number>(SOLVED_KEY, 0);
  /** The square you picked: its number gets the next letter typed. */
  let picked = -1;
  let note = '';

  container.innerHTML = `
    <div class="screen cw">
      <div class="stats">
        <div class="stat"><small>Left</small><b data-left></b></div>
        <button class="btn" data-new>New</button>
        <div class="stat"><small>Solved</small><b data-solved></b></div>
      </div>
      <div class="board-frame cw-board" data-board></div>
      <p class="status-line" data-status aria-live="polite"></p>
      <div class="controls">
        <div class="cw-keys" data-keys></div>
      </div>
    </div>`;

  const boardEl = container.querySelector<HTMLElement>('[data-board]')!;
  const keysEl = container.querySelector<HTMLElement>('[data-keys]')!;
  const statusEl = container.querySelector<HTMLElement>('[data-status]')!;

  const pickedNumber = () => (picked >= 0 ? state.numbers[picked] : 0);

  function update(next: State | null, said = '') {
    if (!next) return;
    const was = isSolved(state);
    state = next;
    note = said;
    if (isSolved(state) && !was) {
      save(SOLVED_KEY, ++solved);
      picked = -1;
    }
    save(STATE_KEY, state);
    render();
  }

  function render() {
    const n = pickedNumber();
    const done = isSolved(state);
    boardEl.innerHTML = `<div class="cw-grid">${state.numbers
      .map((num, i) => {
        if (!num) return '<span class="cw-block" aria-hidden="true"></span>';
        const letter = letterAt(state, i);
        const cls = ['cw-cell', letter ? 'filled' : '', state.given.includes(num) ? 'given' : '', num === n ? 'same' : '', i === picked ? 'picked' : ''].filter(Boolean).join(' ');
        const r = Math.floor(i / SIZE) + 1;
        const c = (i % SIZE) + 1;
        const what = letter ? `${letter.toUpperCase()}${state.given.includes(num) ? ', given' : ''}` : 'no letter yet';
        return `<button class="${cls}" data-cell="${i}" aria-label="Row ${r}, column ${c}, number ${num}, ${what}">${letter ? letter.toUpperCase() : num}</button>`;
      })
      .join('')}</div>`;

    const usedBy = (l: string) => state.guesses.indexOf(l);
    const key = (l: string) => {
      const on = usedBy(l);
      const label = on > 0 ? `${l.toUpperCase()}, on ${on}` : l.toUpperCase();
      return `<button class="btn secondary cw-key${on > 0 ? ' used' : ''}" data-letter="${l}" aria-label="${label}"${done ? ' disabled' : ''}>${l.toUpperCase()}</button>`;
    };
    keysEl.innerHTML = `<div class="cw-keyrow">${[...ROWS[0]].map(key).join('')}</div>
      <div class="cw-keyrow">${[...ROWS[1]].map(key).join('')}</div>
      <div class="cw-keyrow"><button class="btn secondary cw-key cw-word" data-hint${done ? ' disabled' : ''}>Hint</button>${[...ROWS[2]].map(key).join('')}<button class="btn secondary cw-key cw-word" data-erase aria-label="Erase"${done ? ' disabled' : ''}>${ERASE_ICON}</button></div>`;

    const left = usedNumbers(state).filter((num) => !state.guesses[num]).length;
    container.querySelector('[data-left]')!.textContent = String(left);
    container.querySelector('[data-solved]')!.textContent = String(solved);
    statusEl.textContent = statusText(left);
    if (done) showOverlay(boardEl, 'Solved!', [['New puzzle', startNew]]);
    else hideOverlay(boardEl);
  }

  function statusText(left: number): string {
    if (isSolved(state)) return `Every word is spelled out. Puzzles solved: ${solved}.`;
    if (note) return note;
    if (!left) return 'Every number has a letter, but some words aren’t real words yet. Change a letter.';
    const n = pickedNumber();
    if (n) return state.given.includes(n) ? `${n} is ${state.guesses[n].toUpperCase()}: that one’s given.` : `Now type the letter you think ${n} stands for.`;
    return 'Each number stands for one letter. Tap a square, then type the letter you think its number stands for.';
  }

  function startNew() {
    picked = -1;
    update(newGame());
  }

  function type(letter: string) {
    const n = pickedNumber();
    if (!n) {
      note = 'Tap a square first, to pick its number.';
      return render();
    }
    const next = assign(state, n, letter);
    if (!next) {
      note = state.given.includes(n) ? `${n} is given: it’s ${state.guesses[n].toUpperCase()}.` : `${letter.toUpperCase()} is given to another number.`;
      return render();
    }
    update(next);
  }

  function eraseLetter() {
    const next = clear(state, pickedNumber());
    if (next) update(next);
  }

  boardEl.addEventListener('click', (e) => {
    const el = (e.target as Element).closest<HTMLElement>('[data-cell]');
    if (!el || isSolved(state)) return;
    picked = Number(el.dataset.cell);
    note = '';
    render();
  });
  keysEl.addEventListener('click', (e) => {
    const el = (e.target as Element).closest<HTMLElement>('button');
    if (!el) return;
    if (el.dataset.letter) type(el.dataset.letter);
    else if (el.hasAttribute('data-erase')) eraseLetter();
    else if (el.hasAttribute('data-hint')) {
      const h = hint(state, pickedNumber())!;
      update(h.state, `Hint: ${h.number} is ${h.state.key[h.number].toUpperCase()}.`);
    }
  });
  // A keyboard works too.
  const onKey = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || isSolved(state) || document.querySelector('.confirm')) return;
    if (e.key === 'Backspace' || e.key === 'Delete') eraseLetter();
    else if (/^[a-z]$/i.test(e.key)) type(e.key.toLowerCase());
  };
  window.addEventListener('keydown', onKey);
  // A puzzle partway through: New asks first (docs/DESIGN.md, "Screen layout").
  const inProgress = () => !isSolved(state) && state.guesses.some((g, n) => g && !state.given.includes(n));
  container.querySelector('[data-new]')!.addEventListener('click', () => confirmNew(inProgress(), startNew));

  render();

  return () => {
    window.removeEventListener('keydown', onKey);
    save(STATE_KEY, state);
    container.replaceChildren();
  };
}
