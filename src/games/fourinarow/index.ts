import { coach } from '../../core/coach';
import { load, save } from '../../core/storage';
import { showNewButton } from '../../core/icons';
import { confirmNew, levelSetting, settingsHtml } from '../../core/ui';
import { COLS, ROWS, advise, chooseColumn, drop, isValidState, landingRow, newGame, newRound, type Level, type State } from './logic';
import './style.css';

const STATE_KEY = 'fourinarow:state';
/** Pause before the computer moves. */
export const AI_DELAY = 500;

export function mount(container: HTMLElement): () => void {
  const saved = load<unknown>(STATE_KEY, null);
  let state: State = isValidState(saved) ? saved : newGame();
  let timer: number | undefined;

  container.innerHTML = `
    <div class="screen fir">
      <div class="stats">
        <div class="stat"><small>You</small><b data-you></b></div>
        <button class="btn" data-new>New</button>
        <div class="stat"><small>Computer</small><b data-computer></b></div>
      </div>
      <div class="board-frame fir-board" data-board></div>
      <p class="status-line" data-status aria-live="polite"></p>
      <div class="controls" data-controls></div>
    </div>${settingsHtml(levelSetting())}`;

  const boardEl = container.querySelector<HTMLElement>('[data-board]')!;
  const statusEl = container.querySelector<HTMLElement>('[data-status]')!;
  const controlsEl = container.querySelector<HTMLElement>('[data-controls]')!;
  /** Hint: the Strong computer's column and why, without a Right score, since it's
   *  strategy by rules of thumb (src/core/coach.ts). */
  const coaching = coach('fourinarow');
  const levelBtns = container.querySelectorAll<HTMLButtonElement>('[data-level]');

  function update(next: State | null) {
    if (!next) return;
    if (next.board !== state.board || next.turn !== state.turn) coaching.asked = false;
    state = next;
    save(STATE_KEY, state);
    render();
    clearTimeout(timer);
    if (state.result === null && state.turn === 1) {
      timer = window.setTimeout(() => update(drop(state, chooseColumn(state))), AI_DELAY);
    }
  }

  function render() {
    const deciding = state.result === null && state.turn === 0;
    const tip = deciding && coaching.asked ? advise(state) : null;
    // One button per column; each holds that column's six spaces, top to bottom.
    boardEl.innerHTML = Array.from({ length: COLS }, (_, c) => {
      const full = landingRow(state.board, c) < 0;
      const spaces = Array.from({ length: ROWS }, (_, r) => {
        const i = r * COLS + c;
        const d = state.board[i];
        const cls = [d === null ? '' : `p${d}`, state.line?.includes(i) ? 'win' : '', state.last === i ? 'last' : '']
          .filter(Boolean)
          .join(' ');
        return `<span class="fir-space ${cls}"></span>`;
      }).join('');
      const disabled = full || state.result !== null || state.turn !== 0;
      return `<button class="fir-col${tip?.col === c ? ' hint' : ''}" data-col="${c}" aria-label="Column ${c + 1}${full ? ', full' : ''}"${disabled ? ' disabled' : ''}>${spaces}</button>`;
    }).join('');
    container.querySelector('[data-you]')!.textContent = String(state.tally.you);
    container.querySelector('[data-computer]')!.textContent = String(state.tally.computer);
    levelBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.level === state.level)));
    controlsEl.innerHTML = coaching.html(deciding ? (tip ? `Best: the <b>dashed column</b>. ${tip.why}` : '') : null);
    controlsEl.hidden = !deciding;
    statusEl.textContent =
      state.result === 0
        ? 'You win! {new:Play again}'
        : state.result === 1
          ? 'The computer wins. {new:Play again}'
          : state.result === 'draw'
            ? 'The board is full: it’s a draw. {new:Play again}'
            : state.turn === 0
              ? 'Your turn: tap a column to drop a purple disc.'
              : 'The computer is thinking…';
    showNewButton(statusEl);
  }

  controlsEl.addEventListener('click', (e) => {
    if (!(e.target as Element).closest('[data-hint]')) return;
    coaching.asked = true;
    render();
  });
  boardEl.addEventListener('click', (e) => {
    const el = (e.target as Element).closest<HTMLButtonElement>('[data-col]');
    if (el) update(drop(state, Number(el.dataset.col)));
  });
  // A game partway through: New asks first (docs/DESIGN.md, "Screen layout").
  const inProgress = () => state.result === null && state.board.some((c) => c !== null);
  container.querySelector('[data-new]')!.addEventListener('click', () => confirmNew(inProgress(), () => update(newRound(state))));
  levelBtns.forEach((b) => b.addEventListener('click', () => update({ ...state, level: b.dataset.level as Level })));

  update(state);

  return () => {
    clearTimeout(timer);
    container.replaceChildren();
  };
}
