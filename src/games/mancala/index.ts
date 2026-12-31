import { coach } from '../../core/coach';
import { load, save } from '../../core/storage';
import { showNewButton } from '../../core/icons';
import { confirmNew, levelSetting, settingsHtml } from '../../core/ui';
import { STORE, advise, choosePit, isValidState, legalPits, move, newGame, newRound, pitsOf, type Level, type State } from './logic';
import './style.css';

const STATE_KEY = 'mancala:state';
/** Pause before the computer moves, and between its moves when it goes again. */
export const AI_DELAY = 900;

const seeds = (n: number) => `${n} ${n === 1 ? 'seed' : 'seeds'}`;

export function mount(container: HTMLElement): () => void {
  const saved = load<unknown>(STATE_KEY, null);
  let state: State = isValidState(saved) ? saved : newGame();
  let timer: number | undefined;

  container.innerHTML = `
    <div class="screen mc">
      <div class="stats">
        <div class="stat"><small>You</small><b data-you></b></div>
        <button class="btn" data-new>New</button>
        <div class="stat"><small>Computer</small><b data-computer></b></div>
      </div>
      <div class="board-frame mc-board" data-board></div>
      <p class="status-line" data-status aria-live="polite"></p>
      <div class="controls" data-controls></div>
    </div>${settingsHtml(levelSetting())}`;

  const boardEl = container.querySelector<HTMLElement>('[data-board]')!;
  const statusEl = container.querySelector<HTMLElement>('[data-status]')!;
  const controlsEl = container.querySelector<HTMLElement>('[data-controls]')!;
  /** Hint: the Strong computer's pit and why, without a Right score, since it's
   *  strategy by rules of thumb (src/core/coach.ts). */
  const coaching = coach('mancala');
  let hinted: number | null = null;
  const levelBtns = container.querySelectorAll<HTMLButtonElement>('[data-level]');

  function update(next: State | null) {
    if (!next) return;
    if (next.board !== state.board || next.turn !== state.turn) coaching.asked = false;
    state = next;
    save(STATE_KEY, state);
    render();
    clearTimeout(timer);
    if (state.result === null && state.turn === 1) {
      timer = window.setTimeout(() => update(move(state, choosePit(state))), AI_DELAY);
    }
  }

  function pitHtml(i: number, playable: boolean): string {
    const n = state.board[i];
    const mine = i < 6;
    const cls = ['mc-pit', state.last?.pit === i ? 'played' : '', state.last?.end === i ? 'landed' : '', hinted === i ? 'hint' : ''].filter(Boolean).join(' ');
    const label = `${mine ? 'Your' : 'Computer’s'} pit ${mine ? i + 1 : i - 6}: ${seeds(n)}`;
    return mine
      ? `<button class="${cls}" data-pit="${i}" aria-label="${label}"${playable ? '' : ' disabled'}>${n}</button>`
      : `<span class="${cls}" role="img" aria-label="${label}">${n}</span>`;
  }

  function render() {
    const mine = new Set(state.result === null && state.turn === 0 ? legalPits(state.board, 0) : []);
    const tip = mine.size && coaching.asked ? advise(state) : null;
    hinted = tip?.pit ?? null;
    const store = (side: 0 | 1) => {
      const i = STORE[side];
      const cls = ['mc-store', side === 0 ? 'you' : 'them', state.last?.end === i ? 'landed' : ''].filter(Boolean).join(' ');
      return `<span class="${cls}" role="img" aria-label="${side === 0 ? 'Your' : 'Computer’s'} store: ${seeds(state.board[i])}">${state.board[i]}</span>`;
    };
    // Top row runs right to left, so sowing goes around counter-clockwise.
    boardEl.innerHTML = `${store(1)}
      <div class="mc-row them">${[...pitsOf(1)].reverse().map((i) => pitHtml(i, false)).join('')}</div>
      <div class="mc-row you">${pitsOf(0).map((i) => pitHtml(i, mine.has(i))).join('')}</div>
      ${store(0)}`;
    container.querySelector('[data-you]')!.textContent = String(state.board[STORE[0]]);
    container.querySelector('[data-computer]')!.textContent = String(state.board[STORE[1]]);
    levelBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.level === state.level)));
    controlsEl.innerHTML = coaching.html(mine.size ? (tip ? `Best: the pit with the <b>orange outline</b>. ${tip.why}` : '') : null);
    controlsEl.hidden = !mine.size;
    statusEl.textContent = statusText();
    showNewButton(statusEl);
  }

  function statusText(): string {
    const rounds = `Rounds won: you ${state.tally.you}, computer ${state.tally.computer}.`;
    if (state.result === 0) return `You win! ${rounds} {new:Play again}`;
    if (state.result === 1) return `The computer wins. ${rounds} {new:Play again}`;
    if (state.result === 'draw') return `It’s a draw. ${rounds} {new:Play again}`;
    const last = state.last;
    const whoDid = last?.side === 0 ? 'You' : 'The computer';
    const what = !last ? '' : last.captured ? `${whoDid} captured ${seeds(last.captured)}. ` : last.again ? `${whoDid} ended in the store, so ${last.side === 0 ? 'you go' : 'it goes'} again. ` : '';
    if (state.turn === 1) return `${what}The computer is thinking…`;
    return `${what}Your turn: tap one of your pits on the bottom row.`;
  }

  controlsEl.addEventListener('click', (e) => {
    if (!(e.target as Element).closest('[data-hint]')) return;
    coaching.asked = true;
    render();
  });
  boardEl.addEventListener('click', (e) => {
    const el = (e.target as Element).closest<HTMLButtonElement>('[data-pit]');
    if (el && state.turn === 0) update(move(state, Number(el.dataset.pit)));
  });
  // A game partway through: New asks first (docs/DESIGN.md, "Screen layout").
  const inProgress = () => state.result === null && state.last !== null;
  container.querySelector('[data-new]')!.addEventListener('click', () => confirmNew(inProgress(), () => update(newRound(state))));
  levelBtns.forEach((b) => b.addEventListener('click', () => update({ ...state, level: b.dataset.level as Level })));

  update(state);

  return () => {
    clearTimeout(timer);
    container.replaceChildren();
  };
}
