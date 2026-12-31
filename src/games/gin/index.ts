import { cardBack, cardFace, cardSlot } from '../../core/card-view';
import { coach } from '../../core/coach';
import { cardId, cardName, sameCard, type Card } from '../../core/cards';
import { sortHand } from '../../core/tricks';
import { load, save } from '../../core/storage';
import { handHtml } from '../../core/trick-view';
import { RECENT_HTML, recentMoves } from '../../core/recent';
import { showOverlay, hideOverlay, confirmNew, levelSetting, settingsHtml } from '../../core/ui';
import {
  GAME_POINTS,
  KNOCK_AT,
  advise,
  applyTurn,
  bestMelds,
  canKnockWith,
  chooseTurn,
  discard,
  drawDiscard,
  drawStock,
  isValidState,
  newGame,
  nextHand,
  winner,
  type Level,
  type State,
} from './logic';
import './style.css';

const STATE_KEY = 'gin:state';
/** Pause between the computer's draw and discard. */
export const AI_DELAY = 800;

const lower = (c: Card) => cardName(c).replace(/^(Ace|Jack|Queen|King)/, (w) => w.toLowerCase());

/** What a step just did, for the recent moves list; null if nobody moved. */
export function moveText(prev: State, next: State): string | null {
  const p = prev.turn;
  const who = p === 0 ? 'You' : 'The computer';
  if (prev.phase === 'draw' && next.phase === 'discard') {
    if (next.taken) return `${who} took the ${lower(next.taken)} from the pile.`;
    return p === 0 ? `You drew the ${lower(next.hands[0].find((c) => !prev.hands[0].some((h) => sameCard(h, c)))!)}.` : 'The computer drew from the deck.';
  }
  if (prev.phase !== 'discard' || next.discard.length <= prev.discard.length) return null;
  const card = lower(next.discard.at(-1)!);
  const ended = (next.phase === 'handOver' || next.phase === 'gameOver') && next.last!.kind !== 'draw';
  if (!ended) return `${who} discarded the ${card}.`;
  return `${who} ${next.last!.kind === 'gin' ? 'went gin' : 'knocked'}, discarding the ${card}.`;
}

export function mount(container: HTMLElement): () => void {
  const saved = load<unknown>(STATE_KEY, null);
  let state: State = isValidState(saved) ? saved : newGame();
  let knocking = false;
  let timer: number | undefined;

  container.innerHTML = `
    <div class="screen cards gin">
      <div class="stats">
        <div class="stat"><small>You</small><b data-score="0"></b></div>
        <button class="btn" data-new>New</button>
        <div class="stat"><small>Computer</small><b data-score="1"></b></div>
      </div>
      <div class="board-frame gin-table" data-board></div>
      <p class="status-line" data-status aria-live="polite"></p>
      ${RECENT_HTML}
      <div class="controls" data-controls>
        <button class="btn secondary" data-knock aria-pressed="false">Knock</button>
      </div>
    </div>${settingsHtml(levelSetting())}`;

  const boardEl = container.querySelector<HTMLElement>('[data-board]')!;
  const knockBtn = container.querySelector<HTMLButtonElement>('[data-knock]')!;
  const controlsEl = container.querySelector<HTMLElement>('[data-controls]')!;
  /** Hint: the Strong computer's draw or discard and why, without a Right score, since
   *  it's strategy by rules of thumb (src/core/coach.ts). */
  const coaching = coach('gin');
  const statusEl = container.querySelector<HTMLElement>('[data-status]')!;
  const levelBtns = container.querySelectorAll<HTMLButtonElement>('[data-level]');
  const recent = recentMoves(container, 'gin');

  function update(next: State | null) {
    if (!next) return;
    recent.add(moveText(state, next));
    if (next.phase !== state.phase || next.turn !== state.turn) coaching.asked = false;
    state = next;
    knocking = false;
    save(STATE_KEY, state);
    render();
    clearTimeout(timer);
    if ((state.phase === 'draw' || state.phase === 'discard') && state.turn === 1) {
      timer = window.setTimeout(() => update(applyTurn(state, 1, chooseTurn(state, 1))), AI_DELAY);
    }
  }

  /** A new hand or game starts with an empty list. */
  function start(next: State | null) {
    if (!next) return;
    state = next;
    recent.clear();
    update(next);
  }

  const myDraw = () => state.phase === 'draw' && state.turn === 0;
  const myDiscard = () => state.phase === 'discard' && state.turn === 0;
  const canKnock = () => myDiscard() && state.hands[0].some((c) => !(state.taken && sameCard(c, state.taken)) && canKnockWith(state, 0, c));

  /** Your hand with melds first, then loose cards in suit order. */
  function arranged(hand: Card[]) {
    const { melds, deadwood } = bestMelds(hand);
    return { order: [...melds.flat(), ...sortHand(deadwood)], loose: deadwood };
  }

  function render() {
    const done = state.phase === 'handOver' || state.phase === 'gameOver';
    const theirs = done
      ? arranged(state.hands[1]).order.map((c) => cardFace(c)).join('')
      : state.hands[1].map(() => cardBack()).join('');
    const deciding = myDraw() || myDiscard();
    const tip = deciding && coaching.asked ? advise(state, 0) : null;
    const hint = (action: string) => (tip?.turn.action === action ? 'hint' : '');
    const top = state.discard.at(-1);
    const pile = top ? cardFace(top, { button: myDraw(), attrs: 'data-pile', className: hint('pile') }) : cardSlot();
    const { order, loose } = arranged(state.hands[0]);
    const playable = myDiscard()
      ? state.hands[0].filter((c) => !(state.taken && sameCard(c, state.taken)) && (!knocking || canKnockWith(state, 0, c)))
      : [];
    boardEl.innerHTML = `
      <div class="gin-row"><span>Computer${state.dealer === 1 ? ' · dealer' : ''}</span><div class="gin-fan${done ? ' open' : ''}">${theirs}</div></div>
      <div class="gin-row gin-piles">
        <div><span>Deck ${state.stock.length}</span>${cardBack({ button: myDraw(), attrs: 'data-stock', label: 'Draw from the deck', className: hint('stock') })}</div>
        <div><span>Pile</span>${pile}</div>
      </div>
      ${handHtml(order, { playable, marked: { loose, hint: tip?.turn.action === 'discard' ? [tip.turn.card] : [] }, keepOrder: true })}`;
    container.querySelectorAll<HTMLElement>('[data-score]').forEach((el, p) => (el.textContent = String(state.scores[p])));
    levelBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.level === state.level)));
    controlsEl.querySelector('.coach')?.remove();
    if (deciding) controlsEl.insertAdjacentHTML('afterbegin', coaching.html(tip ? `Best: ${tip.text}` : ''));
    knockBtn.hidden = !canKnock();
    knockBtn.setAttribute('aria-pressed', String(knocking));
    statusEl.textContent = statusText(loose);

    if (state.phase === 'handOver') showOverlay(boardEl, handTitle(), [['Next hand', () => start(nextHand(state))]]);
    else if (state.phase === 'gameOver') showOverlay(boardEl, winner(state) === 0 ? 'You win!' : 'The computer wins', [['New game', () => start(newGame(state.level))]]);
    else hideOverlay(boardEl);
  }

  function handTitle(): string {
    const r = state.last!;
    if (r.kind === 'draw') return 'No winner';
    if (r.kind === 'gin') return r.winner === 0 ? 'Gin!' : 'The computer has gin';
    if (r.kind === 'undercut') return r.winner === 0 ? 'Undercut!' : 'You were undercut';
    return r.winner === 0 ? 'You win the hand' : 'The computer wins the hand';
  }

  function statusText(loose: Card[]): string {
    const dw = loose.reduce((t, c) => t + Math.min(c.rank, 10), 0);
    if (state.phase === 'handOver' || state.phase === 'gameOver') {
      const r = state.last!;
      if (r.kind === 'draw') return 'The deck ran low, so nobody scores this hand.';
      const who = r.knocker === 0 ? 'You' : 'The computer';
      const [mine, cpu] = r.deadwood;
      const how = r.kind === 'gin' ? `${who} went gin` : `${who} knocked`;
      const scorer = r.winner === 0 ? 'you score' : 'the computer scores';
      const end = state.phase === 'gameOver' ? ` First to ${GAME_POINTS}: ${winner(state) === 0 ? 'you win!' : 'the computer wins.'}` : '';
      return `${how}. Deadwood: you ${mine}, computer ${cpu}, so ${scorer} ${r.points}.${end}`;
    }
    if (state.turn === 1) return 'The computer is playing…';
    const tip = ` Deadwood: ${dw}.`; // Short: sideways it shares the side bar with recent moves.
    if (myDraw()) return `Your turn: take the ${top()} from the pile, or draw.${tip}`;
    if (knocking) return `Tap a card to discard and knock (you need ${KNOCK_AT} or less deadwood).`;
    return `Tap a card to discard.${canKnock() ? ' You can knock: tap Knock first.' : ''}${tip}`;
  }

  const top = () => lower(state.discard.at(-1)!);

  boardEl.addEventListener('click', (e) => {
    const el = (e.target as Element).closest<HTMLElement>('[data-hand], [data-stock], [data-pile]');
    if (!el) return;
    if (el.hasAttribute('data-stock')) return update(drawStock(state, 0));
    if (el.hasAttribute('data-pile')) return update(drawDiscard(state, 0));
    const c = state.hands[0].find((h) => cardId(h) === el.dataset.card)!;
    update(discard(state, 0, c, knocking));
  });
  controlsEl.addEventListener('click', (e) => {
    if (!(e.target as Element).closest('[data-hint]')) return;
    coaching.asked = true;
    render();
  });
  knockBtn.addEventListener('click', () => {
    knocking = !knocking;
    render();
  });
  // A game partway through: New asks first (docs/DESIGN.md, "Screen layout").
  const inProgress = () => state.phase !== 'gameOver' && (state.scores.some((n) => n > 0) || state.discard.length > 1);
  container.querySelector('[data-new]')!.addEventListener('click', () => confirmNew(inProgress(), () => start(newGame(state.level))));
  levelBtns.forEach((b) => b.addEventListener('click', () => update({ ...state, level: b.dataset.level as Level })));

  update(state);

  return () => {
    clearTimeout(timer);
    save(STATE_KEY, state);
    container.replaceChildren();
  };
}
