import { ERASE_ICON } from '../../core/icons';
import { load, save } from '../../core/storage';
import { confirmNew, hideOverlay, showOverlay } from '../../core/ui';
import { COLORS, GUESSES, PEGS, clear, erase, hint, isOver, isValidState, isWon, newGame, put, submit, useHint, type Clue, type State } from './logic';
import './style.css';

const STATE_KEY = 'codebreaker:state';
const BEST_KEY = 'codebreaker:best';

/** Each color has a number too, so pegs are never told apart by color alone. */
const NAMES = ['red', 'orange', 'yellow', 'green', 'blue', 'purple'];
const peg = (color: number) => `<span class="cb-peg cb-${color}">${color + 1}</span>`;
const pegName = (color: number) => `${color + 1} ${NAMES[color]}`;

/** "2 in the right place, 1 a right color in the wrong place" */
function clueText({ exact, near }: Clue): string {
  if (!exact && !near) return 'No right colors';
  const parts = [];
  if (exact) parts.push(`${exact} in the right place`);
  if (near) parts.push(`${near} ${exact ? 'more ' : ''}a right color in the wrong place`);
  return parts.join(', ');
}

export function mount(container: HTMLElement): () => void {
  const saved = load<unknown>(STATE_KEY, null);
  let state: State = isValidState(saved) ? saved : newGame();
  /** The fewest guesses you've found a code in, or null. */
  let best = load<number | null>(BEST_KEY, null);
  /** What Hint said, until the next change. */
  let note = '';

  container.innerHTML = `
    <div class="screen cb">
      <div class="stats">
        <div class="stat"><small>Guess</small><b data-count></b></div>
        <button class="btn" data-new>New</button>
        <div class="stat"><small>Best</small><b data-best></b></div>
      </div>
      <div class="board-frame cb-board" data-board></div>
      <p class="status-line" data-status aria-live="polite"></p>
      <div class="controls">
        <div class="cb-pad" aria-label="Colors">
          ${Array.from({ length: COLORS }, (_, c) => `<button class="btn secondary cb-key" data-color="${c}" aria-label="${pegName(c)}">${peg(c)}</button>`).join('')}
        </div>
        <button class="btn secondary" data-hint>Hint</button>
        <button class="btn secondary cb-erase" data-erase aria-label="Erase">${ERASE_ICON}</button>
        <button class="btn" data-guess>Guess</button>
      </div>
    </div>`;

  const boardEl = container.querySelector<HTMLElement>('[data-board]')!;
  const statusEl = container.querySelector<HTMLElement>('[data-status]')!;
  const guessBtn = container.querySelector<HTMLButtonElement>('[data-guess]')!;
  const eraseBtn = container.querySelector<HTMLButtonElement>('[data-erase]')!;
  const hintBtn = container.querySelector<HTMLButtonElement>('[data-hint]')!;
  const colorBtns = container.querySelectorAll<HTMLButtonElement>('[data-color]');

  function update(next: State | null, said = '') {
    if (!next) return;
    const finishing = !isOver(state) && isOver(next);
    state = next;
    note = said;
    if (finishing && isWon(state) && (best === null || state.guesses.length < best)) save(BEST_KEY, (best = state.guesses.length));
    save(STATE_KEY, state);
    render();
  }

  /** Four clue marks: a filled dot for each right place, a ring for each right color in the wrong place. */
  const clueHtml = (clue: Clue) =>
    `<span class="cb-clue" role="img" aria-label="${clueText(clue)}">${Array.from({ length: PEGS }, (_, i) =>
      `<span class="cb-mark${i < clue.exact ? ' exact' : i < clue.exact + clue.near ? ' near' : ''}"></span>`).join('')}</span>`;

  function render() {
    const over = isOver(state);
    const rows = Array.from({ length: GUESSES }, (_, r) => {
      const g = state.guesses[r];
      if (g) return `<li class="cb-row" aria-label="Guess ${r + 1}: ${g.code.map(pegName).join(', ')}. ${clueText(g.clue)}.">${g.code.map(peg).join('')}${clueHtml(g.clue)}</li>`;
      if (r === state.guesses.length && !over) {
        const next = state.current.indexOf(null);
        const slots = state.current
          .map((c, i) =>
            c === null
              ? `<span class="cb-slot${i === next ? ' next' : ''}" role="img" aria-label="Slot ${i + 1}, empty"></span>`
              : `<button class="cb-slot" data-slot="${i}" aria-label="Slot ${i + 1}, ${pegName(c)}. Tap to clear">${peg(c)}</button>`)
          .join('');
        return `<li class="cb-row current" aria-label="Your guess">${slots}<span class="cb-clue"></span></li>`;
      }
      return `<li class="cb-row future" aria-hidden="true">${'<span class="cb-hole"></span>'.repeat(PEGS)}<span class="cb-clue"></span></li>`;
    }).join('');
    boardEl.innerHTML = `<ol class="cb-rows">${rows}</ol>`;
    container.querySelector('[data-count]')!.textContent = `${Math.min(state.guesses.length + (over ? 0 : 1), GUESSES)}/${GUESSES}`;
    container.querySelector('[data-best]')!.textContent = best === null ? '–' : String(best);
    const full = !state.current.includes(null);
    colorBtns.forEach((b) => (b.disabled = over || full));
    guessBtn.disabled = over || !full;
    eraseBtn.disabled = over || state.current.every((c) => c === null);
    hintBtn.disabled = over;
    statusEl.textContent = statusText();
    if (over) {
      const won = isWon(state);
      showOverlay(boardEl, won ? 'You found it!' : 'Out of guesses', [['New code', startNew]]);
    } else hideOverlay(boardEl);
  }

  function statusText(): string {
    const n = state.guesses.length;
    if (isWon(state)) return `You found the code in ${n} guess${n === 1 ? '' : 'es'}!`;
    if (isOver(state)) return `Out of guesses. The code was ${state.secret.map((c) => c + 1).join(' ')}.`;
    if (note) return note;
    if (!n) return `Tap colors to fill the ${PEGS} slots, then tap Guess. Find the code in ${GUESSES} guesses.`;
    const left = GUESSES - n;
    return `${clueText(state.guesses[n - 1].clue)}. ${left} guess${left === 1 ? '' : 'es'} left.`;
  }

  function startNew() {
    update(newGame());
  }

  boardEl.addEventListener('click', (e) => {
    const el = (e.target as Element).closest<HTMLElement>('[data-slot]');
    if (el) update(clear(state, Number(el.dataset.slot)));
  });
  colorBtns.forEach((b) => b.addEventListener('click', () => update(put(state, Number(b.dataset.color)))));
  eraseBtn.addEventListener('click', () => update(erase(state)));
  guessBtn.addEventListener('click', () => update(submit(state)));
  hintBtn.addEventListener('click', () => {
    const h = hint(state)!;
    const why = state.guesses.length
      ? h.left === 1
        ? 'Hint: only one code fits your clues, and it’s in the slots. Tap Guess.'
        : `Hint: ${h.left} codes still fit your clues. The guess in the slots narrows them down the most. Tap Guess to try it.`
      : 'Hint: any code could be it. Two of one color and two of another is a strong start. Tap Guess to try it.';
    update(useHint(state), why);
  });
  // A code partway through: New asks first (docs/DESIGN.md, "Screen layout").
  container.querySelector('[data-new]')!.addEventListener('click', () => confirmNew(state.guesses.length > 0 && !isOver(state), startNew));

  render();

  return () => {
    save(STATE_KEY, state);
    container.replaceChildren();
  };
}
