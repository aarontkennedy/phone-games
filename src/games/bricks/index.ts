import { load, save } from '../../core/storage';
import { confirmNew, hideOverlay, settingRow, settingsHtml, showOverlay } from '../../core/ui';
import { BALL_R, BRICK_H, BRICK_W, COLS, H, PADDLE_H, PADDLE_W, PADDLE_Y, ROWS, W, brickBox, isValidState, launch, movePaddle, newGame, speedFor, step, type State } from './logic';
import './style.css';

const STATE_KEY = 'bricks:state';
const BEST_KEY = 'bricks:best';
const SPEED_KEY = 'bricks:speed';

/** The ball's speed on level 1, in board units a second. */
export const SPEEDS = { slow: 230, medium: 300, fast: 380 } as const;
type Speed = keyof typeof SPEEDS;
/** How fast the arrow buttons and keys move the paddle, in board units a second. */
export const PADDLE_SPEED = 320;
/** The longest slice of time one frame may move the game on, so a hiccup can't skip ahead. */
const MAX_FRAME = 0.05;

/** Keys that move the paddle, and which way. */
const KEYS: Record<string, number | undefined> = { ArrowLeft: -1, ArrowRight: 1, a: -1, d: 1 };

const pct = (n: number, of: number) => `${(n / of) * 100}%`;

const arrow = (dir: 'left' | 'right', label: string) =>
  `<button class="btn secondary br-arrow" data-hold="${dir}" aria-label="${label}"><svg viewBox="0 0 24 24" class="br-${dir}" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>`;

export function mount(container: HTMLElement): () => void {
  const saved = load<unknown>(STATE_KEY, null);
  let state: State = isValidState(saved) ? saved : newGame();
  let best = Math.max(load<number>(BEST_KEY, 0), state.score);
  const savedSpeed = load<string>(SPEED_KEY, 'medium');
  let speed: Speed = Object.hasOwn(SPEEDS, savedSpeed) ? (savedSpeed as Speed) : 'medium';
  /** A ball in flight is paused until you carry on; one on the paddle just waits for a tap. */
  let paused = state.launched;
  let frame: number | null = null;
  /** The last frame's time, or null before the first frame of a run. */
  let last: number | null = null;
  /** Which way an arrow button or key is moving the paddle: -1, 0 or 1. */
  let hold = 0;
  let note = '';

  container.innerHTML = `
    <div class="screen br">
      <div class="stats">
        <div class="stat"><small>Score</small><b data-score></b></div>
        <div class="stat"><small>Balls</small><b data-balls></b></div>
        <button class="btn" data-new>New</button>
        <div class="stat"><small>Best</small><b data-best></b></div>
      </div>
      <div class="board-frame br-board" data-board role="img" aria-label="The bricks, the ball and your paddle">
        <div class="br-field">
          ${Array.from({ length: ROWS * COLS }, (_, i) => {
            const [x, y] = brickBox(i);
            return `<div class="br-brick br-row${Math.floor(i / COLS)}" data-brick="${i}" style="left:${pct(x, W)};top:${pct(y, H)};width:${pct(BRICK_W, W)};height:${pct(BRICK_H, H)}"></div>`;
          }).join('')}
          <div class="br-paddle" data-paddle style="width:${pct(PADDLE_W, W)};height:${pct(PADDLE_H, H)};top:${pct(PADDLE_Y, H)}"></div>
          <div class="br-ball" data-ball style="width:${pct(BALL_R * 2, W)};height:${pct(BALL_R * 2, H)}"></div>
        </div>
      </div>
      <p class="status-line" data-status aria-live="polite"></p>
      <div class="controls">${arrow('left', 'Move left')}<button class="btn secondary" data-pause></button>${arrow('right', 'Move right')}</div>
    </div>${settingsHtml(
      settingRow(
        'Speed',
        (Object.keys(SPEEDS) as Speed[]).map((s) => `<button data-speed="${s}">${s[0].toUpperCase() + s.slice(1)}</button>`).join(''),
        'Changes take effect right away.',
      ),
    )}`;

  const boardEl = container.querySelector<HTMLElement>('[data-board]')!;
  const fieldEl = container.querySelector<HTMLElement>('.br-field')!;
  const bricks = [...container.querySelectorAll<HTMLElement>('[data-brick]')];
  const paddleEl = container.querySelector<HTMLElement>('[data-paddle]')!;
  const ballEl = container.querySelector<HTMLElement>('[data-ball]')!;
  const statusEl = container.querySelector<HTMLElement>('[data-status]')!;
  const pauseBtn = container.querySelector<HTMLButtonElement>('[data-pause]')!;
  const speedBtns = [...container.querySelectorAll<HTMLButtonElement>('[data-speed]')];

  /** Moves the ball and paddle; cheap enough for every frame. */
  function place() {
    paddleEl.style.left = pct(state.paddle - PADDLE_W / 2, W);
    ballEl.style.left = pct(state.ball.x - BALL_R, W);
    ballEl.style.top = pct(state.ball.y - BALL_R, H);
  }

  function render() {
    place();
    bricks.forEach((b, i) => (b.hidden = !state.bricks[i]));
    container.querySelector('[data-score]')!.textContent = String(state.score);
    container.querySelector('[data-balls]')!.textContent = String(state.balls);
    container.querySelector('[data-best]')!.textContent = String(best);
    pauseBtn.textContent = paused ? 'Go' : 'Pause';
    pauseBtn.disabled = state.over || !state.launched;
    speedBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.speed === speed)));
    const text = statusText();
    if (statusEl.textContent !== text) statusEl.textContent = text;
    if (state.over) showOverlay(boardEl, 'Game over', [['Play again', startNew]]);
    else hideOverlay(boardEl);
  }

  function statusText(): string {
    if (state.over) return `Out of balls. Score ${state.score}, on level ${state.level}.`;
    if (paused) return 'Paused. Tap Go to carry on.';
    if (!state.launched) return `${note}Level ${state.level}: tap the board to launch the ball. Drag to move the paddle.`;
    return `Level ${state.level}: keep the ball up and break every brick.`;
  }

  function persist() {
    if (state.score > best) {
      best = state.score;
      save(BEST_KEY, best);
    }
    save(STATE_KEY, state);
  }

  function loop(now: number) {
    frame = null;
    const seconds = last === null ? 0 : Math.min(Math.max((now - last) / 1000, 0), MAX_FRAME);
    last = now;
    if (hold) state = movePaddle(state, state.paddle + hold * PADDLE_SPEED * seconds);
    const { state: next, events } = step(state, seconds, speedFor(SPEEDS[speed], state.level));
    state = next;
    if (events.broke.length || events.missed || events.cleared) {
      if (events.missed) note = state.balls ? `Missed! ${state.balls} ball${state.balls === 1 ? '' : 's'} left. ` : '';
      if (events.cleared) note = 'Every brick broken! ';
      if (events.missed || events.cleared) navigator.vibrate?.(15);
      persist();
      render();
    } else place();
    run();
  }

  /** Keeps frames coming while there's anything to move. */
  function run() {
    const moving = !state.over && !paused && (state.launched || hold !== 0);
    if (moving && frame === null) frame = requestAnimationFrame(loop);
    else if (!moving) {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      last = null; // the time stopped doesn't count
    }
  }

  function setPaused(on: boolean) {
    if (state.over || !state.launched || paused === on) return;
    paused = on;
    persist();
    render();
    run();
  }

  function go() {
    if (state.over) return;
    if (paused) setPaused(false);
    else if (!state.launched) {
      note = '';
      state = launch(state);
      persist();
      render();
      run();
    }
  }

  function startNew() {
    paused = false;
    note = '';
    state = newGame();
    persist();
    render();
    run();
  }

  // Dragging on the board puts the paddle under your finger; a tap launches the ball.
  let drag: { id: number; x: number; moved: boolean } | null = null;
  const boardX = (clientX: number) => {
    const box = fieldEl.getBoundingClientRect();
    return box.width ? ((clientX - box.left) / box.width) * W : state.paddle;
  };
  boardEl.addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest('.overlay')) return;
    drag = { id: e.pointerId, x: e.clientX, moved: false };
  });
  boardEl.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id || state.over || paused) return;
    if (Math.abs(e.clientX - drag.x) > 10) drag.moved = true;
    if (!drag.moved) return;
    state = movePaddle(state, boardX(e.clientX));
    place();
  });
  boardEl.addEventListener('pointerup', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const tapped = !drag.moved;
    drag = null;
    if (tapped) go();
    else if (!state.launched) persist();
  });
  boardEl.addEventListener('pointercancel', () => {
    drag = null;
  });
  // A keyboard or screen reader "click" on the board launches too.
  boardEl.addEventListener('click', (e) => {
    if ((e as MouseEvent).detail === 0 && !(e.target as Element).closest('.overlay')) go();
  });

  // The arrow buttons move the paddle while held.
  const controls = container.querySelector<HTMLElement>('.controls')!;
  controls.addEventListener('pointerdown', (e) => {
    const btn = (e.target as Element).closest<HTMLElement>('[data-hold]');
    if (!btn || state.over || paused) return;
    hold = btn.dataset.hold === 'left' ? -1 : 1;
    run();
  });
  const release = () => {
    if (!hold) return;
    hold = 0;
    if (!state.launched) persist();
    run();
  };
  controls.addEventListener('pointerup', release);
  controls.addEventListener('pointercancel', release);
  controls.addEventListener('pointerleave', release);
  pauseBtn.addEventListener('click', () => setPaused(!paused));

  const onKey = (e: KeyboardEvent) => {
    const dir = KEYS[e.key];
    if (e.type === 'keydown' && dir && !state.over && !paused) {
      e.preventDefault();
      hold = dir;
      run();
    } else if (e.type === 'keyup' && dir === hold) release();
    else if (e.type === 'keydown' && e.key === ' ') {
      e.preventDefault();
      if (state.launched && !paused) setPaused(true);
      else go();
    }
  };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);

  speedBtns.forEach((b) =>
    b.addEventListener('click', () => {
      speed = b.dataset.speed as Speed;
      save(SPEED_KEY, speed);
      render();
    }),
  );

  const onVisibility = () => {
    if (document.hidden) {
      hold = 0;
      setPaused(true);
      run();
    }
  };
  document.addEventListener('visibilitychange', onVisibility);

  const inProgress = () => (state.score > 0 || state.launched) && !state.over;
  container.querySelector('[data-new]')!.addEventListener('click', () => {
    setPaused(true);
    confirmNew(inProgress(), startNew);
  });
  render();

  return () => {
    if (frame !== null) cancelAnimationFrame(frame);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('keyup', onKey);
    document.removeEventListener('visibilitychange', onVisibility);
    save(STATE_KEY, state);
    container.replaceChildren();
  };
}
