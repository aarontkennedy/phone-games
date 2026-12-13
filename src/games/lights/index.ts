import { load, save } from '../../core/storage';
import { confirmNew, hideOverlay, showOverlay } from '../../core/ui';
import { SIZE, allOff, hint, isValidState, newGame, restart, tap, type State } from './logic';
import './style.css';

const STATE_KEY = 'lights:state';
const SOLVED_KEY = 'lights:solved';

export function mount(container: HTMLElement): () => void {
  const saved = load<unknown>(STATE_KEY, null);
  let state: State = isValidState(saved) ? saved : newGame();
  /** Puzzles solved, ever. */
  let solved = load<number>(SOLVED_KEY, 0);
  let history: State[] = [];
  /** Hint's light, outlined until your next tap. */
  let tip: number | null = null;

  container.innerHTML = `
    <div class="screen lt">
      <div class="stats">
        <div class="stat"><small>Moves</small><b data-moves></b></div>
        <button class="btn" data-new>New</button>
        <div class="stat"><small>Fewest</small><b data-fewest></b></div>
      </div>
      <div class="board-frame lt-board" data-board></div>
      <p class="status-line" data-status aria-live="polite"></p>
      <div class="controls">
        <button class="btn secondary" data-hint>Hint</button>
        <button class="btn secondary" data-undo>Undo</button>
        <button class="btn secondary" data-restart>Restart</button>
      </div>
    </div>`;

  const boardEl = container.querySelector<HTMLElement>('[data-board]')!;
  const statusEl = container.querySelector<HTMLElement>('[data-status]')!;
  const hintBtn = container.querySelector<HTMLButtonElement>('[data-hint]')!;
  const undoBtn = container.querySelector<HTMLButtonElement>('[data-undo]')!;
  const restartBtn = container.querySelector<HTMLButtonElement>('[data-restart]')!;

  function set(next: State, keepHistory = true) {
    if (keepHistory) history = [...history.slice(-199), state];
    const wasOff = allOff(state);
    state = next;
    tip = null;
    if (allOff(state) && !wasOff) save(SOLVED_KEY, ++solved);
    save(STATE_KEY, state);
    render();
  }

  function render() {
    const lit = state.lights.filter(Boolean).length;
    boardEl.innerHTML = `<div class="lt-grid">${state.lights
      .map((on, i) => {
        const r = Math.floor(i / SIZE) + 1;
        const c = (i % SIZE) + 1;
        const cls = ['lt-light', on ? 'on' : '', tip === i ? 'hint' : ''].filter(Boolean).join(' ');
        return `<button class="${cls}" data-cell="${i}" aria-label="Light ${on ? 'on' : 'off'}, row ${r}, column ${c}${tip === i ? ', hint' : ''}"></button>`;
      })
      .join('')}</div>`;
    container.querySelector('[data-moves]')!.textContent = String(state.moves);
    container.querySelector('[data-fewest]')!.textContent = String(state.fewest);
    const done = allOff(state);
    hintBtn.disabled = done;
    undoBtn.disabled = done || !history.length;
    restartBtn.disabled = done || state.moves === 0;
    statusEl.textContent = statusText(lit);
    if (done) {
      const title = state.moves <= state.fewest ? 'Perfect!' : 'All off!';
      showOverlay(boardEl, title, [['New puzzle', startNew]]);
    } else hideOverlay(boardEl);
  }

  function statusText(lit: number): string {
    if (allOff(state)) {
      const how = state.moves <= state.fewest ? 'the fewest taps possible' : `${state.moves} taps (the fewest is ${state.fewest})`;
      return `Every light is off, in ${how}. Puzzles solved: ${solved}.`;
    }
    if (tip !== null) return 'Hint: tap the outlined light. It’s on the shortest way to all off from here.';
    const left = `${lit} light${lit === 1 ? '' : 's'} on.`;
    return state.moves ? left : `Tap a light to switch it and the lights beside it. Turn them all off. ${left}`;
  }

  function startNew() {
    history = [];
    set(newGame(), false);
  }

  boardEl.addEventListener('click', (e) => {
    const el = (e.target as Element).closest<HTMLElement>('[data-cell]');
    const next = el && tap(state, Number(el.dataset.cell));
    if (next) set(next);
  });
  hintBtn.addEventListener('click', () => {
    tip = hint(state);
    render();
  });
  undoBtn.addEventListener('click', () => {
    state = history.pop()!;
    tip = null;
    save(STATE_KEY, state);
    render();
  });
  restartBtn.addEventListener('click', () => set(restart(state)));
  // A puzzle partway through: New asks first (docs/DESIGN.md, "Screen layout").
  container.querySelector('[data-new]')!.addEventListener('click', () => confirmNew(state.moves > 0 && !allOff(state), startNew));

  render();

  return () => {
    save(STATE_KEY, state);
    container.replaceChildren();
  };
}
