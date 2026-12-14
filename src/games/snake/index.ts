import { onArrowKeys, onSwipe, type Direction } from '../../core/input';
import { load, save } from '../../core/storage';
import { confirmNew, hideOverlay, settingRow, settingsHtml, showOverlay } from '../../core/ui';
import { SIZE, START_LENGTH, isValidState, newGame, tick, turn, type State } from './logic';
import './style.css';

const STATE_KEY = 'snake:state';
const BEST_KEY = 'snake:best';
const SPEED_KEY = 'snake:speed';

/** Milliseconds a square, for each speed. */
export const SPEEDS = { slow: 230, medium: 170, fast: 115 } as const;
type Speed = keyof typeof SPEEDS;

const arrow = (dir: Direction, label: string) =>
  `<button class="btn secondary sn-arrow" data-dir="${dir}" aria-label="${label}"><svg viewBox="0 0 24 24" class="sn-${dir}" aria-hidden="true"><path d="M5 15l7-7 7 7"/></svg></button>`;

export function mount(container: HTMLElement): () => void {
  const saved = load<unknown>(STATE_KEY, null);
  let state: State = isValidState(saved) ? saved : newGame();
  let best = Math.max(load<number>(BEST_KEY, 0), state.score);
  const savedSpeed = load<string>(SPEED_KEY, 'medium');
  let speed: Speed = Object.hasOwn(SPEEDS, savedSpeed) ? (savedSpeed as Speed) : 'medium';
  let timer: ReturnType<typeof setInterval> | null = null;
  /** Whether this game has begun (before that, the screen says how to start). */
  let started = isValidState(saved);

  container.innerHTML = `
    <div class="screen sn">
      <div class="stats">
        <div class="stat"><small>Score</small><b data-score></b></div>
        <button class="btn" data-new>New</button>
        <div class="stat"><small>Best</small><b data-best></b></div>
      </div>
      <div class="board-frame sn-board" data-board role="img" aria-label="The snake's board"><div class="sn-grid">${'<div class="sn-cell"></div>'.repeat(SIZE * SIZE)}</div></div>
      <p class="status-line" data-status aria-live="polite"></p>
      <div class="controls">${arrow('left', 'Left')}${arrow('up', 'Up')}${arrow('down', 'Down')}${arrow('right', 'Right')}</div>
    </div>${settingsHtml(
      settingRow(
        'Speed',
        (Object.keys(SPEEDS) as Speed[]).map((s) => `<button data-speed="${s}">${s[0].toUpperCase() + s.slice(1)}</button>`).join(''),
        'Changes take effect right away.',
      ),
    )}`;

  const boardEl = container.querySelector<HTMLElement>('[data-board]')!;
  const cells = [...container.querySelectorAll<HTMLElement>('.sn-cell')];
  const statusEl = container.querySelector<HTMLElement>('[data-status]')!;
  const speedBtns = [...container.querySelectorAll<HTMLButtonElement>('[data-speed]')];
  const running = () => timer !== null;

  function render() {
    const body = new Set(state.snake);
    cells.forEach((cell, i) => {
      cell.className = i === state.snake[0] ? 'sn-cell head' : body.has(i) ? 'sn-cell body' : i === state.food ? 'sn-cell food' : 'sn-cell';
    });
    container.querySelector('[data-score]')!.textContent = String(state.score);
    container.querySelector('[data-best]')!.textContent = String(best);
    speedBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.speed === speed)));
    const text = statusText();
    if (statusEl.textContent !== text) statusEl.textContent = text;
    if (state.end === 'full') showOverlay(boardEl, 'You filled the board!', [['Play again', startNew]]);
    else if (state.end) showOverlay(boardEl, 'Game over', [['Play again', startNew]]);
    else hideOverlay(boardEl);
  }

  function statusText(): string {
    if (state.end === 'full') return `The snake fills the whole board. Score ${state.score}!`;
    if (state.end) return `The snake ran into ${state.end === 'wall' ? 'the wall' : 'itself'}. Score ${state.score}.`;
    if (running()) return 'Eat the red dots. Don’t hit the walls or yourself. Tap the board to pause.';
    if (!started) return 'Swipe, or tap an arrow, to start. The snake moves on its own: you steer.';
    return 'Paused. Swipe, or tap an arrow, to go on.';
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  function step() {
    state = tick(state);
    if (state.score > best) {
      best = state.score;
      save(BEST_KEY, best);
    }
    save(STATE_KEY, state);
    if (state.end) {
      stop();
      navigator.vibrate?.(15);
    }
    render();
  }

  function go() {
    if (running() || state.end) return;
    started = true;
    timer = setInterval(step, SPEEDS[speed]);
    render();
  }

  function pause() {
    if (!running()) return;
    stop();
    save(STATE_KEY, state);
    render();
  }

  function steer(dir: Direction) {
    if (state.end) return;
    state = turn(state, dir);
    go();
  }

  function startNew() {
    stop();
    state = newGame();
    started = false;
    save(STATE_KEY, state);
    render();
  }

  container.querySelector('.controls')!.addEventListener('click', (e) => {
    const btn = (e.target as Element).closest<HTMLElement>('[data-dir]');
    if (btn) steer(btn.dataset.dir as Direction);
  });

  // A swipe steers; a tap pauses or goes on. The click after a swipe is ignored.
  let swiped = false;
  const stopSwipe = onSwipe(boardEl, (dir) => {
    swiped = true;
    steer(dir);
  });
  boardEl.addEventListener('click', (e) => {
    if ((e.target as Element).closest('.overlay')) return; // Play again, not a tap on the board
    if (swiped) swiped = false;
    else if (running()) pause();
    else if (!state.end) go();
  });
  const stopKeys = onArrowKeys(steer);
  const onSpace = (e: KeyboardEvent) => {
    if (e.key !== ' ' || state.end) return;
    e.preventDefault();
    if (running()) pause();
    else go();
  };
  window.addEventListener('keydown', onSpace);

  speedBtns.forEach((b) =>
    b.addEventListener('click', () => {
      speed = b.dataset.speed as Speed;
      save(SPEED_KEY, speed);
      if (running()) {
        stop();
        go();
      }
      render();
    }),
  );

  const onVisibility = () => {
    if (document.hidden) pause();
  };
  document.addEventListener('visibilitychange', onVisibility);

  const inProgress = () => state.snake.length > START_LENGTH && !state.end;
  container.querySelector('[data-new]')!.addEventListener('click', () => {
    pause();
    confirmNew(inProgress(), startNew);
  });
  render();

  return () => {
    stop();
    stopSwipe();
    stopKeys();
    window.removeEventListener('keydown', onSpace);
    document.removeEventListener('visibilitychange', onVisibility);
    container.replaceChildren();
  };
}
