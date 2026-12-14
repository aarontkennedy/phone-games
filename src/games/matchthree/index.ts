import { load, save } from '../../core/storage';
import { confirmNew, hideOverlay, showOverlay } from '../../core/ui';
import { MOVES, SIZE, hint, isValidState, neighbors, newGame, swap, type State } from './logic';
import './style.css';

const STATE_KEY = 'matchthree:state';
const BEST_KEY = 'matchthree:best';
/** How long each step of a chain shows. */
export const STEP_MS = 220;
/** How far a finger must move for a swipe (docs/DESIGN.md, "Touch"). */
const SWIPE = 24;

/** Each kind of gem has its own shape as well as its own color. */
const GEMS: [name: string, shape: string][] = [
  ['red circle', '<circle cx="12" cy="12" r="9"/>'],
  ['blue square', '<rect x="4" y="4" width="16" height="16" rx="2"/>'],
  ['green diamond', '<path d="M12 2l10 10-10 10L2 12z"/>'],
  ['amber triangle', '<path d="M12 3l10 18H2z"/>'],
  ['purple hexagon', '<path d="M7 3h10l5 9-5 9H7l-5-9z"/>'],
  ['pink cross', '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>'],
];
const gem = (kind: number) => `<svg viewBox="0 0 24 24" class="mt-gem mt-k${kind}" aria-hidden="true">${GEMS[kind][1]}</svg>`;

interface Frame {
  board: number[];
  /** Gems about to clear. */
  pop: number[];
}

export function mount(container: HTMLElement): () => void {
  const saved = load<unknown>(STATE_KEY, null);
  let state: State = isValidState(saved) ? saved : newGame();
  let best = Math.max(load<number>(BEST_KEY, 0), state.score);
  let selected: number | null = null;
  let tip: [number, number] | null = null;
  let note = '';
  /** The chain being shown, one step at a time; empty when there's nothing to show. */
  let frames: Frame[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;

  container.innerHTML = `
    <div class="screen mt">
      <div class="stats">
        <div class="stat"><small>Swaps</small><b data-moves></b></div>
        <div class="stat"><small>Score</small><b data-score></b></div>
        <button class="btn" data-new>New</button>
        <div class="stat"><small>Best</small><b data-best></b></div>
      </div>
      <div class="board-frame mt-board" data-board><div class="mt-grid">${Array.from(
        { length: SIZE * SIZE },
        (_, i) => `<button class="mt-cell" data-cell="${i}"></button>`,
      ).join('')}</div></div>
      <p class="status-line" data-status aria-live="polite"></p>
      <div class="controls">
        <button class="btn secondary" data-hint>Hint</button>
      </div>
    </div>`;

  const boardEl = container.querySelector<HTMLElement>('[data-board]')!;
  const cells = [...container.querySelectorAll<HTMLButtonElement>('[data-cell]')];
  const statusEl = container.querySelector<HTMLElement>('[data-status]')!;
  const hintBtn = container.querySelector<HTMLButtonElement>('[data-hint]')!;
  const busy = () => frames.length > 0;

  function render() {
    const frame = frames[0];
    const board = frame?.board ?? state.board;
    const pop = new Set(frame?.pop ?? []);
    cells.forEach((cell, i) => {
      const kind = board[i];
      const cls = ['mt-cell', selected === i ? 'picked' : '', tip?.includes(i) ? 'hint' : '', pop.has(i) ? 'pop' : ''];
      cell.className = cls.filter(Boolean).join(' ');
      cell.innerHTML = gem(kind);
      cell.setAttribute('aria-label', `${GEMS[kind][0]}, row ${Math.floor(i / SIZE) + 1}, column ${(i % SIZE) + 1}${selected === i ? ', picked' : ''}${tip?.includes(i) ? ', hint' : ''}`);
    });
    container.querySelector('[data-moves]')!.textContent = String(state.moves);
    container.querySelector('[data-score]')!.textContent = String(state.score);
    container.querySelector('[data-best]')!.textContent = String(best);
    hintBtn.disabled = state.over || busy();
    statusEl.textContent = statusText();
    if (state.over && !busy()) showOverlay(boardEl, 'Out of swaps', [['Play again', startNew]]);
    else hideOverlay(boardEl);
  }

  function statusText(): string {
    if (state.over && !busy()) return `That was your last swap. Final score ${state.score}.`;
    if (note) return note;
    if (tip) return 'Hint: swap the two outlined gems.';
    if (selected !== null) return 'Now tap a gem beside it to swap them.';
    return state.moves === MOVES ? 'Swap two gems side by side to line up three of a kind. Swipe a gem, or tap two.' : 'Swap two gems to make a line.';
  }

  function showNext() {
    frames.shift();
    timer = null;
    if (frames.length) timer = setTimeout(showNext, STEP_MS);
    render();
  }

  function trySwap(a: number, b: number) {
    selected = null;
    tip = null;
    const before = state.score;
    const turn = swap(state, a, b);
    if (!turn) {
      note = 'No line there. A swap must line up three of a kind.';
      render();
      return;
    }
    state = turn.state;
    if (state.score > best) {
      best = state.score;
      save(BEST_KEY, best);
    }
    save(STATE_KEY, state);
    const chain = turn.steps.length;
    note = `${state.score - before} points${chain > 1 ? `, from a chain of ${chain}` : ''}.${turn.shuffled ? ' No swap was left, so the gems were shuffled.' : ''}`;
    frames = [{ board: turn.swapped, pop: turn.steps[0].cleared }, ...turn.steps.map((step, i) => ({ board: step.board, pop: turn.steps[i + 1]?.cleared ?? [] }))];
    if (turn.shuffled) frames.push({ board: state.board, pop: [] });
    timer = setTimeout(showNext, STEP_MS);
    navigator.vibrate?.(15);
    render();
  }

  function tapGem(i: number) {
    if (busy() || state.over) return;
    note = '';
    if (selected === null || selected === i) selected = selected === i ? null : i;
    else if (neighbors(selected, i)) {
      trySwap(selected, i);
      return;
    } else selected = i;
    render();
  }

  // Swipes: from a gem, toward the one to swap it with. The click that follows is ignored.
  let start: { i: number; x: number; y: number; id: number } | null = null;
  let swiped = false;
  boardEl.addEventListener('pointerdown', (e) => {
    const cell = (e.target as Element).closest<HTMLElement>('[data-cell]');
    start = cell ? { i: Number(cell.dataset.cell), x: e.clientX, y: e.clientY, id: e.pointerId } : null;
  });
  boardEl.addEventListener('pointerup', (e) => {
    if (!start || e.pointerId !== start.id) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const from = start.i;
    start = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE || busy() || state.over) return;
    swiped = true;
    const r = Math.floor(from / SIZE);
    const c = from % SIZE;
    const [tr, tc] = Math.abs(dx) > Math.abs(dy) ? [r, c + Math.sign(dx)] : [r + Math.sign(dy), c];
    if (tr < 0 || tr >= SIZE || tc < 0 || tc >= SIZE) return;
    trySwap(from, tr * SIZE + tc);
  });
  boardEl.addEventListener('pointercancel', () => {
    start = null;
  });
  boardEl.addEventListener('click', (e) => {
    if (swiped) {
      swiped = false;
      return;
    }
    const cell = (e.target as Element).closest<HTMLElement>('[data-cell]');
    if (cell) tapGem(Number(cell.dataset.cell));
  });

  hintBtn.addEventListener('click', () => {
    tip = hint(state);
    selected = null;
    note = '';
    render();
  });

  function startNew() {
    if (timer) clearTimeout(timer);
    timer = null;
    frames = [];
    selected = null;
    tip = null;
    note = '';
    state = newGame();
    save(STATE_KEY, state);
    render();
  }

  const inProgress = () => state.moves < MOVES && !state.over;
  container.querySelector('[data-new]')!.addEventListener('click', () => confirmNew(inProgress(), startNew));
  render();

  return () => {
    if (timer) clearTimeout(timer);
    container.replaceChildren();
  };
}
