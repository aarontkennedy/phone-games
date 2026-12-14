import { load, save } from '../../core/storage';
import { confirmNew, hideOverlay, levelSetting, settingsHtml, showOverlay } from '../../core/ui';
import { GOAL, MIN_WORD, chooseLetter, headingFor, hint, isValidState, newGame, nextRound, play, type Level, type State } from './logic';
import './style.css';

const STATE_KEY = 'wordchain:state';
/** Pause before the computer's letter, so you can follow along. */
export const AI_DELAY = 700;
const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

/** " (it could have been HEAVIER)": a word the chain was heading for before its last letter. */
function couldBe(chain: string): string {
  const word = headingFor(chain);
  return word ? ` (it could have been ${word.toUpperCase()})` : '';
}

export function mount(container: HTMLElement): () => void {
  const saved = load<unknown>(STATE_KEY, null);
  let state: State = isValidState(saved) ? saved : newGame();
  let timer: number | undefined;
  /** What Hint said, until the next letter. */
  let note = '';

  container.innerHTML = `
    <div class="screen wc">
      <div class="stats">
        <div class="stat"><small>You</small><b data-you></b></div>
        <button class="btn" data-new>New</button>
        <div class="stat"><small>Computer</small><b data-computer></b></div>
      </div>
      <div class="board-frame wc-board" data-board></div>
      <p class="status-line" data-status aria-live="polite"></p>
      <div class="controls">
        <div class="wc-keys" data-keys></div>
      </div>
    </div>${settingsHtml(levelSetting())}`;

  const boardEl = container.querySelector<HTMLElement>('[data-board]')!;
  const keysEl = container.querySelector<HTMLElement>('[data-keys]')!;
  const statusEl = container.querySelector<HTMLElement>('[data-status]')!;
  const levelBtns = container.querySelectorAll<HTMLButtonElement>('[data-level]');

  const myTurn = () => state.phase === 'playing' && state.turn === 'you';

  function update(next: State | null, said = '') {
    if (!next) return;
    state = next;
    note = said;
    save(STATE_KEY, state);
    render();
    schedule();
  }

  /** The computer adds its letter after a pause. */
  function schedule() {
    clearTimeout(timer);
    timer = undefined;
    if (state.phase === 'playing' && state.turn === 'computer') timer = window.setTimeout(() => update(play(state, chooseLetter(state))), AI_DELAY);
  }

  function render() {
    const chain = state.chain.toUpperCase();
    const ended = state.phase !== 'playing' ? state.last! : null;
    const tiles = [...chain].map((l, i) => `<span class="wc-tile${ended && i === chain.length - 1 ? ' last' : ''}">${l}</span>`).join('');
    boardEl.innerHTML = `<div class="wc-chain" role="img" aria-label="${chain ? `The chain: ${[...chain].join(' ')}` : 'No letters yet'}">${tiles || '<span class="wc-tile empty"></span>'}</div>`;

    const key = (l: string) => `<button class="btn secondary wc-key" data-letter="${l}"${myTurn() ? '' : ' disabled'}>${l.toUpperCase()}</button>`;
    keysEl.innerHTML =
      state.phase === 'roundOver'
        ? '<button class="btn wc-next" data-next>Next round</button>'
        : `<div class="wc-keyrow">${[...ROWS[0]].map(key).join('')}</div>
          <div class="wc-keyrow">${[...ROWS[1]].map(key).join('')}</div>
          <div class="wc-keyrow"><button class="btn secondary wc-key wc-word" data-hint${myTurn() ? '' : ' disabled'}>Hint</button>${[...ROWS[2]].map(key).join('')}</div>`;

    container.querySelector('[data-you]')!.textContent = String(state.score.you);
    container.querySelector('[data-computer]')!.textContent = String(state.score.computer);
    levelBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.level === state.level)));
    statusEl.textContent = statusText();
    if (state.phase === 'gameOver') showOverlay(boardEl, state.score.you >= GOAL ? 'You win!' : 'The computer wins', [['New game', startNew]]);
    else hideOverlay(boardEl);
  }

  function statusText(): string {
    const end = state.last;
    if (state.phase !== 'playing' && end) {
      const who = end.loser === 'you' ? 'You' : 'The computer';
      const how =
        end.why === 'word'
          ? `${who} spelled ${end.chain.toUpperCase()}`
          : `No word starts with ${end.chain.toUpperCase()}${couldBe(end.chain.slice(0, -1))}, so ${who.toLowerCase()} lose${end.loser === 'you' ? '' : 's'} the round`;
      const point = end.why === 'word' ? `, so ${end.loser === 'you' ? 'the computer wins' : 'you win'} the round.` : '.';
      if (state.phase === 'roundOver') return `${how}${point}`;
      return `${how}${point} ${state.score.you >= GOAL ? `You win the game ${state.score.you} to ${state.score.computer}!` : `The computer wins the game ${state.score.computer} to ${state.score.you}.`}`;
    }
    if (state.turn === 'computer') return 'The computer is thinking…';
    if (note) return note;
    if (!state.chain) return `Your turn: start the chain with any letter. Don’t finish a word of ${MIN_WORD} or more letters, and keep it the start of a word.`;
    return 'Your turn: add a letter.';
  }

  function startNew() {
    update(newGame(state.level));
  }

  keysEl.addEventListener('click', (e) => {
    const el = (e.target as Element).closest<HTMLElement>('button');
    if (!el) return;
    if (el.dataset.letter) update(myTurn() ? play(state, el.dataset.letter) : null);
    else if (el.hasAttribute('data-next')) update(nextRound(state));
    else if (el.hasAttribute('data-hint')) {
      const h = hint(state)!;
      const L = h.letter.toUpperCase();
      note = !h.word
        ? `Hint: every letter ends the round here. ${L} at least spells a word.`
        : h.sure
          ? `Hint: add ${L}, heading for ${h.word.toUpperCase()}. Play it right and the computer has to finish a word.`
          : `Hint: add ${L}, heading for ${h.word.toUpperCase()}. The computer can still win if it plays well.`;
      render();
    }
  });
  // A keyboard works too.
  const onKey = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || !myTurn() || document.querySelector('.confirm')) return;
    if (/^[a-z]$/i.test(e.key)) update(play(state, e.key));
  };
  window.addEventListener('keydown', onKey);
  // A game partway through: New asks first (docs/DESIGN.md, "Screen layout").
  const inProgress = () => state.phase !== 'gameOver' && (state.chain !== '' || state.score.you + state.score.computer > 0);
  container.querySelector('[data-new]')!.addEventListener('click', () => confirmNew(inProgress(), startNew));
  levelBtns.forEach((b) => b.addEventListener('click', () => update({ ...state, level: b.dataset.level as Level })));

  render();
  schedule();

  return () => {
    clearTimeout(timer);
    window.removeEventListener('keydown', onKey);
    save(STATE_KEY, state);
    container.replaceChildren();
  };
}
