import { load, save } from '../../core/storage';
import { confirmNew, hideOverlay, showOverlay } from '../../core/ui';
import { SHAPES, SIZE, aim, extent, fits, fitsAnywhere, hint, isValidState, newGame, place, type State } from './logic';
import './style.css';

const STATE_KEY = 'blockpuzzle:state';
const BEST_KEY = 'blockpuzzle:best';
/** How far a drag must move before it counts as a drag, not a tap (docs/DESIGN.md, "Touch"). */
const WOBBLE = 10;

/** A piece drawn small, for the tray. */
const miniPiece = (name: string) => {
  const [h, w] = extent(name);
  const on = new Set(SHAPES[name].cells.map(([r, c]) => r * w + c));
  return `<span class="bp-mini" style="grid-template-columns: repeat(${w}, 1fr)">${Array.from(
    { length: h * w },
    (_, i) => `<span class="${on.has(i) ? `bp-c${SHAPES[name].color}` : ''}"></span>`,
  ).join('')}</span>`;
};

export function mount(container: HTMLElement): () => void {
  const saved = load<unknown>(STATE_KEY, null);
  let state: State = isValidState(saved) ? saved : newGame();
  let best = Math.max(load<number>(BEST_KEY, 0), state.score);
  /** The tray slot picked, if any. */
  let picked: number | null = null;
  /** Where the picked piece would go: its top-left corner. */
  let ghost: [number, number] | null = null;
  /** Whether Hint chose the piece and the spot. */
  let hinted = false;
  /** Squares that just cleared, shown briefly. */
  let cleared = new Set<number>();
  let note = '';

  container.innerHTML = `
    <div class="screen bp">
      <div class="stats">
        <div class="stat"><small>Score</small><b data-score></b></div>
        <button class="btn" data-new>New</button>
        <div class="stat"><small>Best</small><b data-best></b></div>
      </div>
      <div class="board-frame bp-board" data-board><div class="bp-grid">${Array.from(
        { length: SIZE * SIZE },
        (_, i) => `<button class="bp-cell" data-cell="${i}"></button>`,
      ).join('')}</div></div>
      <p class="status-line" data-status aria-live="polite"></p>
      <div class="controls bp-controls">
        <div class="bp-tray" data-tray></div>
        <button class="btn secondary" data-hint>Hint</button>
      </div>
    </div>`;

  const boardEl = container.querySelector<HTMLElement>('[data-board]')!;
  const gridEl = container.querySelector<HTMLElement>('.bp-grid')!;
  const cells = [...container.querySelectorAll<HTMLButtonElement>('[data-cell]')];
  const trayEl = container.querySelector<HTMLElement>('[data-tray]')!;
  const statusEl = container.querySelector<HTMLElement>('[data-status]')!;
  const hintBtn = container.querySelector<HTMLButtonElement>('[data-hint]')!;

  const ghostCells = (): number[] =>
    picked === null || !ghost ? [] : SHAPES[state.tray[picked]!].cells.map(([dr, dc]) => (ghost![0] + dr) * SIZE + ghost![1] + dc);
  const ghostFits = () => picked !== null && ghost !== null && fits(state.board, state.tray[picked]!, ghost[0], ghost[1]);

  function render() {
    const shadow = new Set(ghostCells());
    const good = ghostFits();
    cells.forEach((cell, i) => {
      const v = state.board[i];
      const cls = ['bp-cell', v ? `bp-c${v}` : '', shadow.has(i) ? (good ? 'ghost' : 'ghost bad') : '', cleared.has(i) ? 'clear' : ''];
      cell.className = cls.filter(Boolean).join(' ');
      cell.setAttribute('aria-label', `Row ${Math.floor(i / SIZE) + 1}, column ${(i % SIZE) + 1}, ${v ? 'filled' : 'empty'}${shadow.has(i) ? ', piece goes here' : ''}`);
    });
    trayEl.innerHTML = state.tray
      .map((name, slot) => {
        if (name === null) return `<span class="bp-slot empty" aria-hidden="true"></span>`;
        const room = fitsAnywhere(state.board, name);
        const label = `Piece of ${SHAPES[name].cells.length} square${SHAPES[name].cells.length === 1 ? '' : 's'}${room ? '' : ', no room for it'}`;
        return `<button class="bp-slot${room ? '' : ' stuck'}${hinted && picked === slot ? ' hint' : ''}" data-piece="${slot}" aria-pressed="${picked === slot}" aria-label="${label}">${miniPiece(name)}</button>`;
      })
      .join('');
    container.querySelector('[data-score]')!.textContent = String(state.score);
    container.querySelector('[data-best]')!.textContent = String(best);
    hintBtn.disabled = state.over;
    statusEl.textContent = statusText();
    if (state.over) showOverlay(boardEl, 'No room left', [['New game', startNew]]);
    else hideOverlay(boardEl);
  }

  function statusText(): string {
    if (state.over) return `No piece fits anywhere. Final score ${state.score}.`;
    if (note) return note;
    if (picked !== null && ghost) {
      if (!ghostFits()) return 'It doesn’t fit there. Tap another square.';
      return hinted ? 'Hint: tap the outlined squares to place the piece there.' : 'Tap the outlined squares again to place it, or tap another square.';
    }
    if (picked !== null) return 'Tap a square for the middle of the piece, or drag it onto the board.';
    return state.score ? 'Pick a piece below, then tap the board.' : 'Drag a piece onto the board, or tap it and then a square.';
  }

  function update(next: State) {
    state = next;
    if (state.score > best) {
      best = state.score;
      save(BEST_KEY, best);
    }
    save(STATE_KEY, state);
  }

  function reset() {
    picked = null;
    ghost = null;
    hinted = false;
    note = '';
  }

  function putDown(slot: number, r: number, c: number) {
    const done = place(state, slot, r, c);
    if (!done) return;
    reset();
    cleared = new Set(done.cleared);
    if (done.lines) note = `${done.lines === 1 ? 'A line' : `${done.lines} lines`} cleared: ${done.state.score - state.score} points.`;
    update(done.state);
    navigator.vibrate?.(15);
    render();
    cleared = new Set();
  }

  function startNew() {
    reset();
    update(newGame());
    render();
  }

  function pick(slot: number) {
    const again = picked === slot;
    reset();
    if (!again) picked = slot;
    render();
  }

  function tapCell(i: number) {
    if (state.over) return;
    if (picked === null) {
      note = 'Pick a piece first: tap one below the board.';
      render();
      return;
    }
    if (ghost && ghostFits() && ghostCells().includes(i)) {
      putDown(picked, ghost[0], ghost[1]);
      return;
    }
    note = '';
    hinted = false;
    ghost = aim(state.tray[picked]!, Math.floor(i / SIZE), i % SIZE);
    render();
  }

  boardEl.addEventListener('click', (e) => {
    const cell = (e.target as Element).closest<HTMLElement>('[data-cell]');
    if (cell) tapCell(Number(cell.dataset.cell));
  });

  hintBtn.addEventListener('click', () => {
    const h = hint(state);
    if (!h) return;
    reset();
    picked = h.slot;
    ghost = [h.r, h.c];
    hinted = true;
    render();
  });

  // Dragging a piece from the tray. The piece is aimed a little above the finger, so the
  // finger doesn't hide where it's going.
  let drag: { slot: number; x: number; y: number; id: number; moved: boolean } | null = null;

  /** The square a drag at (x, y) aims at, or null off the board. */
  function squareAt(x: number, y: number): [number, number] | null {
    const box = gridEl.getBoundingClientRect();
    if (!box.width) return null;
    const size = box.width / SIZE;
    const col = Math.floor((x - box.left) / size);
    const row = Math.floor((y - size * 1.5 - box.top) / size);
    return row >= 0 && row < SIZE && col >= 0 && col < SIZE ? [row, col] : null;
  }

  trayEl.addEventListener('pointerdown', (e) => {
    const piece = (e.target as Element).closest<HTMLElement>('[data-piece]');
    if (!piece || state.over) return;
    drag = { slot: Number(piece.dataset.piece), x: e.clientX, y: e.clientY, id: e.pointerId, moved: false };
  });
  const move = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < WOBBLE) return;
    if (!drag.moved) {
      reset();
      picked = drag.slot;
      drag.moved = true;
    }
    const at = squareAt(e.clientX, e.clientY);
    const next = at ? aim(state.tray[drag.slot]!, at[0], at[1]) : null;
    if (next?.[0] !== ghost?.[0] || next?.[1] !== ghost?.[1]) {
      ghost = next;
      render();
    }
  };
  const up = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { slot, moved } = drag;
    drag = null;
    if (!moved) pick(slot);
    else if (ghost && ghostFits()) putDown(slot, ghost[0], ghost[1]);
    else {
      reset(); // let go somewhere it doesn't fit: the piece goes back
      render();
    }
  };
  const cancel = () => {
    drag = null;
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', cancel);
  // A tap from the keyboard (Enter or Space) only clicks: it has no pointer.
  trayEl.addEventListener('click', (e) => {
    const piece = (e.target as Element).closest<HTMLElement>('[data-piece]');
    if (piece && (e as MouseEvent).detail === 0) pick(Number(piece.dataset.piece));
  });

  const inProgress = () => state.score > 0 && !state.over;
  container.querySelector('[data-new]')!.addEventListener('click', () => confirmNew(inProgress(), startNew));
  render();

  return () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    container.replaceChildren();
  };
}
