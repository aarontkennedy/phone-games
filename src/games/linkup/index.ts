import { load, save } from '../../core/storage';
import { confirmNew, hideOverlay, settingRow, settingsHtml, showOverlay } from '../../core/ui';
import {
  LEVELS,
  begin,
  clearAll,
  extend,
  hint,
  isFilled,
  isJoined,
  isSolved,
  isValidState,
  joinedCount,
  lineAt,
  newGame,
  pairAt,
  touching,
  type Level,
  type State,
} from './logic';
import './style.css';

const STATE_KEY = 'linkup:state';
const SOLVED_KEY = 'linkup:solved';

export function mount(container: HTMLElement): () => void {
  const saved = load<unknown>(STATE_KEY, null);
  let state: State = isValidState(saved) ? saved : newGame();
  let solved = load<number>(SOLVED_KEY, 0);
  let history: State[] = [];
  /** The pair being drawn: its line carries on from its end with the next square you tap. */
  let active: number | null = null;
  /** A drag in progress: the square it last reached. */
  let dragging: number | null = null;
  let note = '';

  container.innerHTML = `
    <div class="screen nl">
      <div class="stats">
        <div class="stat"><small>Joined</small><b data-joined></b></div>
        <button class="btn" data-new>New</button>
        <div class="stat"><small>Solved</small><b data-solved></b></div>
      </div>
      <div class="board-frame nl-board" data-board></div>
      <p class="status-line" data-status aria-live="polite"></p>
      <div class="controls">
        <button class="btn secondary" data-hint>Hint</button>
        <button class="btn secondary" data-undo>Undo</button>
        <button class="btn secondary" data-clear>Clear</button>
      </div>
    </div>${settingsHtml(settingRow('Size', Object.entries(LEVELS).map(([id, l]) => `<button data-level="${id}">${l.label}</button>`).join(''), 'Starts a new puzzle.'))}`;

  const boardEl = container.querySelector<HTMLElement>('[data-board]')!;
  const statusEl = container.querySelector<HTMLElement>('[data-status]')!;
  const hintBtn = container.querySelector<HTMLButtonElement>('[data-hint]')!;
  const undoBtn = container.querySelector<HTMLButtonElement>('[data-undo]')!;
  const clearBtn = container.querySelector<HTMLButtonElement>('[data-clear]')!;
  const levelBtns = container.querySelectorAll<HTMLButtonElement>('[data-level]');

  /** Shows a new state: the lines changed, so it can be undone. */
  function set(next: State, said = '') {
    const wasSolved = isSolved(state);
    state = next;
    note = said;
    if (active !== null && isJoined(state, active) && dragging === null) active = null;
    if (isSolved(state) && !wasSolved) {
      save(SOLVED_KEY, ++solved);
      active = null;
    }
    save(STATE_KEY, state);
    render();
  }

  function remember() {
    history = [...history.slice(-99), state];
  }

  function render() {
    const n = state.size;
    const done = isSolved(state);
    const tail = active === null ? null : state.paths[active].at(-1);
    const cells = Array.from({ length: n * n }, (_, i) => {
      const end = pairAt(state, i);
      const line = lineAt(state, i);
      const r = Math.floor(i / n) + 1;
      const c = (i % n) + 1;
      const what = end !== null ? `number ${end + 1}` : line !== null ? `line ${line + 1}` : 'empty';
      const cls = ['nl-cell', i === tail ? 'tail' : ''].filter(Boolean).join(' ');
      const disc = end !== null ? `<span class="nl-end nl-${end}">${end + 1}</span>` : '';
      return `<button class="${cls}" data-cell="${i}" aria-label="Row ${r}, column ${c}, ${what}">${disc}</button>`;
    }).join('');
    // Lines are drawn under the numbers: every rim in the text color first, then each line
    // in its pair's color, so no rim covers a line beside it.
    const drawn = state.paths.map((p, k) => [k, p.map((cell) => `${(cell % n) + 0.5},${Math.floor(cell / n) + 0.5}`).join(' ')] as const).filter(([k]) => state.paths[k].length > 1);
    const lines = drawn.map(([, pts]) => `<polyline class="nl-rim" points="${pts}"/>`).join('') + drawn.map(([k, pts]) => `<polyline class="nl-line nl-${k}" points="${pts}"/>`).join('');
    boardEl.innerHTML = `<div class="nl-grid" style="--n:${n}">${cells}<svg class="nl-lines" viewBox="0 0 ${n} ${n}" aria-hidden="true">${lines}</svg></div>`;
    container.querySelector('[data-joined]')!.textContent = `${joinedCount(state)}/${state.ends.length}`;
    container.querySelector('[data-solved]')!.textContent = String(solved);
    levelBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.level === state.boardSize)));
    hintBtn.disabled = done;
    undoBtn.disabled = done || !history.length;
    clearBtn.disabled = done || !drawn.length;
    statusEl.textContent = statusText();
    if (done) showOverlay(boardEl, 'Solved!', [['New puzzle', () => startNew()]]);
    else hideOverlay(boardEl);
  }

  function statusText(): string {
    if (isSolved(state)) return `Every pair is joined and every square is filled. Puzzles solved: ${solved}.`;
    if (note) return note;
    if (active !== null) return `Drag, or tap the squares next to the end, to draw the line for ${active + 1}.`;
    if (joinedCount(state) === state.ends.length && !isFilled(state)) return 'Every pair is joined, but some squares are empty. Every square must be filled.';
    return 'Join each pair of matching numbers with a line. Lines can’t cross, and together they fill every square.';
  }

  function startNew(level: Level = state.boardSize) {
    history = [];
    active = null;
    set(newGame(level));
  }

  // --- Drawing: drag from a number or a line's end, or tap squares one at a time ---

  const cellFrom = (e: MouseEvent): number | null => {
    // A finger keeps sending moves to the square it started on, so look under it instead.
    const under = document.elementFromPoint?.(e.clientX, e.clientY) ?? (e.target as Element);
    const el = under?.closest<HTMLElement>('[data-cell]');
    return el && boardEl.contains(el) ? Number(el.dataset.cell) : null;
  };

  /** Carries the active line on toward a square, a square at a time along a row or column. */
  function drawTo(cell: number) {
    const k = active!;
    let s = state;
    for (let guard = 0; guard < state.size * 2; guard++) {
      const end = s.paths[k].at(-1)!;
      if (end === cell) break;
      const n = s.size;
      const [r, c, tr, tc] = [Math.floor(end / n), end % n, Math.floor(cell / n), cell % n];
      if (r !== tr && c !== tc) break; // not in line: wait for the finger to reach a neighbor
      const step = r === tr ? end + Math.sign(tc - c) : end + Math.sign(tr - r) * n;
      const next = extend(s, k, step);
      if (!next) break;
      s = next;
    }
    if (s !== state) set(s);
  }

  /** A tap or the start of a drag on a square. */
  function press(cell: number) {
    const tail = active === null ? null : state.paths[active].at(-1)!;
    // Next to the end of the line being drawn: carry it on (cutting through another line).
    const end = pairAt(state, cell);
    if (active !== null && tail !== null && touching(state.size, tail, cell) && (end === null || end === active) && lineAt(state, cell) !== active) {
      const next = extend(state, active, cell);
      if (next) {
        remember();
        return set(next);
      }
    }
    const started = begin(state, cell);
    if (!started) {
      note = active === null ? 'Start from a number, or the end of a line.' : `That square isn’t next to the end of the line for ${active + 1}.`;
      return render();
    }
    remember();
    active = started.pair;
    set(started.state);
  }

  boardEl.addEventListener('pointerdown', (e) => {
    const cell = cellFrom(e);
    dragging = null; // a new press: any drag before it is over, even if its lift-off went astray
    if (cell === null || isSolved(state)) return;
    press(cell);
    dragging = active === null ? null : cell;
  });
  boardEl.addEventListener('pointermove', (e) => {
    if (dragging === null || active === null) return;
    const cell = cellFrom(e);
    if (cell === null || cell === dragging) return;
    dragging = cell;
    drawTo(cell);
  });
  const stop = () => {
    if (dragging === null) return;
    dragging = null;
    if (active !== null && isJoined(state, active)) active = null;
    render();
  };
  // On the whole page: the finger may lift off outside the board, or off a square that was
  // redrawn under it (which no longer reaches the board).
  document.addEventListener('pointerup', stop);
  document.addEventListener('pointercancel', stop);
  // Keyboard: Enter or Space on a square is a tap (a pointer tap sends no click with detail 0).
  boardEl.addEventListener('click', (e) => {
    if (e.detail !== 0) return;
    const el = (e.target as Element).closest<HTMLElement>('[data-cell]');
    if (el && !isSolved(state)) press(Number(el.dataset.cell));
  });

  hintBtn.addEventListener('click', () => {
    const h = hint(state)!;
    remember();
    active = null;
    set(h.state, `Hint: drew the line for ${h.pair + 1}.`);
  });
  undoBtn.addEventListener('click', () => {
    active = null;
    set(history.pop()!);
  });
  clearBtn.addEventListener('click', () => {
    remember();
    active = null;
    set(clearAll(state));
  });
  const inProgress = () => state.paths.some((p) => p.length > 1) && !isSolved(state);
  container.querySelector('[data-new]')!.addEventListener('click', () => confirmNew(inProgress(), () => startNew()));
  levelBtns.forEach((b) =>
    b.addEventListener('click', () => {
      const level = b.dataset.level as Level;
      if (level !== state.boardSize) confirmNew(inProgress(), () => startNew(level));
    }),
  );

  render();

  return () => {
    document.removeEventListener('pointerup', stop);
    document.removeEventListener('pointercancel', stop);
    save(STATE_KEY, state);
    container.replaceChildren();
  };
}
