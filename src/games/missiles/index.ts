import { load, save } from '../../core/storage';
import { confirmNew, hideOverlay, settingRow, settingsHtml, showOverlay } from '../../core/ui';
import {
  BASE_X, BASE_Y, CITY_W, CITY_X, GROUND_Y, H, LOWEST_SHOT, W, blastRadius, fire, isValidState, newGame, rocketsFor, speedFor, startWave, step, type State,
} from './logic';
import './style.css';

const STATE_KEY = 'missiles:state';
const BEST_KEY = 'missiles:best';
const SPEED_KEY = 'missiles:speed';

/** Rockets' speed on wave 1, in board units a second. */
export const SPEEDS = { slow: 28, medium: 38, fast: 50 } as const;
type Speed = keyof typeof SPEEDS;
/** How far an arrow key moves the keyboard's aim. */
export const KEY_STEP = 15;
/** The longest slice of time one frame may move the game on, so a hiccup can't skip ahead. */
const MAX_FRAME = 0.05;

const KEYS: Record<string, [number, number] | undefined> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** A city: three blocks of building, or a low heap once it's hit. */
const city = (i: number) => {
  const x = CITY_X[i] - CITY_W / 2;
  return `<g class="ms-city" data-city="${i}">
    <path class="ms-standing" d="M${x} ${GROUND_Y}v-12h8v-6h6v10h4v-14h7v8h5v14z"/>
    <path class="ms-ruin" d="M${x} ${GROUND_Y}l6-5 5 3 7-6 6 4 6-2v6z"/>
  </g>`;
};

const n = (v: number) => v.toFixed(1);

export function mount(container: HTMLElement): () => void {
  const saved = load<unknown>(STATE_KEY, null);
  let state: State = isValidState(saved) ? saved : newGame();
  let best = Math.max(load<number>(BEST_KEY, 0), state.score);
  const savedSpeed = load<string>(SPEED_KEY, 'medium');
  let speed: Speed = Object.hasOwn(SPEEDS, savedSpeed) ? (savedSpeed as Speed) : 'medium';
  /** A wave under way comes back paused; you carry on when you're ready. */
  let paused = state.phase === 'playing';
  let frame: number | null = null;
  let last: number | null = null;
  let note = '';
  /** Where the keyboard aims; shown once a key moves it. */
  const aim = { x: W / 2, y: H / 3, shown: false };

  container.innerHTML = `
    <div class="screen ms">
      <div class="stats">
        <div class="stat"><small>Score</small><b data-score></b></div>
        <div class="stat"><small>Shots</small><b data-shots></b></div>
        <button class="btn" data-new>New</button>
        <div class="stat"><small>Best</small><b data-best></b></div>
      </div>
      <div class="board-frame ms-board" data-board role="img" aria-label="The sky, the rockets, your cities and the launcher between them">
        <div class="ms-field" data-field>
          <svg viewBox="0 0 ${W} ${H}" aria-hidden="true">
            <line class="ms-low" x1="0" x2="${W}" y1="${LOWEST_SHOT}" y2="${LOWEST_SHOT}"/>
            <g data-sky></g>
            <rect class="ms-ground" x="0" y="${GROUND_Y}" width="${W}" height="${H - GROUND_Y}"/>
            ${CITY_X.map((_, i) => city(i)).join('')}
            <path class="ms-base" d="M${BASE_X - 14} ${GROUND_Y}l6-${GROUND_Y - BASE_Y - 4}h16l6 ${GROUND_Y - BASE_Y - 4}z M${BASE_X - 3} ${BASE_Y + 4}v-6h6v6z"/>
            <g class="ms-aim" data-aim hidden><circle r="9"/><path d="M-14 0h8M6 0h8M0-14v8M0 6v8"/></g>
          </svg>
        </div>
      </div>
      <p class="status-line" data-status aria-live="polite"></p>
      <div class="controls"><button class="btn secondary" data-pause></button></div>
    </div>${settingsHtml(
      settingRow(
        'Speed',
        (Object.keys(SPEEDS) as Speed[]).map((s) => `<button data-speed="${s}">${s[0].toUpperCase() + s.slice(1)}</button>`).join(''),
        'Changes take effect right away.',
      ),
    )}`;

  const boardEl = container.querySelector<HTMLElement>('[data-board]')!;
  const fieldEl = container.querySelector<HTMLElement>('[data-field]')!;
  const skyEl = container.querySelector('[data-sky]')!;
  const aimEl = container.querySelector<SVGGElement>('[data-aim]')!;
  const cityEls = [...container.querySelectorAll<SVGGElement>('[data-city]')];
  const statusEl = container.querySelector<HTMLElement>('[data-status]')!;
  const pauseBtn = container.querySelector<HTMLButtonElement>('[data-pause]')!;
  const speedBtns = [...container.querySelectorAll<HTMLButtonElement>('[data-speed]')];

  /** Rockets, interceptors and bursts; cheap enough for every frame. */
  function draw() {
    skyEl.innerHTML =
      state.rockets.map((r) => `<line class="ms-trail" x1="${n(r.x0)}" y1="${n(r.y0)}" x2="${n(r.x)}" y2="${n(r.y)}"/><circle class="ms-rocket" cx="${n(r.x)}" cy="${n(r.y)}" r="3"/>`).join('') +
      state.flying
        .map(
          (f) =>
            `<line class="ms-path" x1="${BASE_X}" y1="${BASE_Y}" x2="${n(f.x)}" y2="${n(f.y)}"/><circle class="ms-shot" cx="${n(f.x)}" cy="${n(f.y)}" r="2.5"/>` +
            `<path class="ms-target" d="M${n(f.tx - 4)} ${n(f.ty - 4)}l8 8m0-8l-8 8"/>`,
        )
        .join('') +
      state.blasts.map((b) => `<circle class="ms-blast" cx="${n(b.x)}" cy="${n(b.y)}" r="${n(blastRadius(b.t))}"/>`).join('');
    container.querySelector('[data-shots]')!.textContent = String(state.shots);
  }

  function render() {
    draw();
    cityEls.forEach((el, i) => el.classList.toggle('down', !state.cities[i]));
    aimEl.toggleAttribute('hidden', !aim.shown || state.phase === 'over');
    aimEl.setAttribute('transform', `translate(${aim.x} ${aim.y})`);
    container.querySelector('[data-score]')!.textContent = String(state.score);
    container.querySelector('[data-best]')!.textContent = String(best);
    pauseBtn.textContent = paused ? 'Go' : 'Pause';
    pauseBtn.disabled = state.phase !== 'playing';
    speedBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.speed === speed)));
    const text = statusText();
    if (statusEl.textContent !== text) statusEl.textContent = text;
    if (state.phase === 'over') showOverlay(boardEl, 'Game over', [['Play again', startNew]]);
    else hideOverlay(boardEl);
  }

  function statusText(): string {
    if (state.phase === 'over') return `Every city is gone. Score ${state.score}, on wave ${state.wave}.`;
    if (state.phase === 'ready') return `${note}Wave ${state.wave}: ${rocketsFor(state.wave)} rockets. Tap the board to begin.`;
    if (paused) return 'Paused. Tap Go to carry on.';
    if (!state.shots) return `${note}Out of shots: hold on!`;
    return `${note}Wave ${state.wave}: tap the sky to burst the rockets.`;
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
    const { state: next, events } = step(state, seconds, speedFor(SPEEDS[speed], state.wave));
    state = next;
    if (events.hit.length || events.cleared || events.destroyed || state.phase !== 'playing') {
      if (events.hit.length) {
        const left = state.cities.filter(Boolean).length;
        note = `A city is hit! ${left} left. `;
        navigator.vibrate?.(30);
      }
      if (events.cleared) {
        const { bonus, rebuilt } = events.cleared;
        note = `Wave ${state.wave - 1} cleared: +${bonus} bonus${rebuilt === null ? '' : ', and a city rebuilt'}. `;
      }
      persist();
      render();
    } else draw();
    run();
  }

  /** Keeps frames coming while a wave is under way. */
  function run() {
    const moving = state.phase === 'playing' && !paused;
    if (moving && frame === null) frame = requestAnimationFrame(loop);
    else if (!moving) {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      last = null; // the time stopped doesn't count
    }
  }

  function setPaused(on: boolean) {
    if (state.phase !== 'playing' || paused === on) return;
    paused = on;
    persist();
    render();
    run();
  }

  /** Starts a waiting wave, or carries on after a pause. True if it did either. */
  function go(): boolean {
    if (state.phase === 'ready') {
      note = '';
      state = startWave(state);
      persist();
      render();
      run();
      return true;
    }
    if (paused) {
      setPaused(false);
      return true;
    }
    return false;
  }

  function shootAt(x: number, y: number) {
    if (go() || state.phase !== 'playing') return;
    const before = state.shots;
    state = fire(state, x, y);
    if (state.shots === before) return;
    note = '';
    persist();
    render();
  }

  function startNew() {
    paused = false;
    note = '';
    state = newGame();
    persist();
    render();
    run();
  }

  // A touch on the board sends an interceptor there, straight away.
  boardEl.addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest('.overlay') || state.phase === 'over') return;
    const box = fieldEl.getBoundingClientRect();
    if (!box.width) return;
    shootAt(((e.clientX - box.left) / box.width) * W, ((e.clientY - box.top) / box.height) * H);
  });
  // A keyboard or screen reader "click" on the board shoots at the keyboard's aim.
  boardEl.addEventListener('click', (e) => {
    if ((e as MouseEvent).detail === 0 && !(e.target as Element).closest('.overlay') && state.phase !== 'over') shootAt(aim.x, aim.y);
  });
  pauseBtn.addEventListener('click', () => setPaused(!paused));

  const onKey = (e: KeyboardEvent) => {
    const move = KEYS[e.key];
    if (move && state.phase !== 'over') {
      e.preventDefault();
      aim.x = Math.min(Math.max(aim.x + move[0] * KEY_STEP, 0), W);
      aim.y = Math.min(Math.max(aim.y + move[1] * KEY_STEP, 0), LOWEST_SHOT);
      aim.shown = true;
      render();
    } else if (e.key === 'Enter' && state.phase !== 'over' && !(e.target as Element | null)?.closest?.('button')) {
      e.preventDefault();
      aim.shown = true;
      shootAt(aim.x, aim.y);
    } else if (e.key === ' ') {
      e.preventDefault();
      if (state.phase === 'playing' && !paused) setPaused(true);
      else go();
    }
  };
  window.addEventListener('keydown', onKey);

  speedBtns.forEach((b) =>
    b.addEventListener('click', () => {
      speed = b.dataset.speed as Speed;
      save(SPEED_KEY, speed);
      render();
    }),
  );

  const onVisibility = () => {
    if (document.hidden) setPaused(true);
  };
  document.addEventListener('visibilitychange', onVisibility);

  const inProgress = () => (state.score > 0 || state.phase === 'playing') && state.phase !== 'over';
  container.querySelector('[data-new]')!.addEventListener('click', () => {
    setPaused(true);
    confirmNew(inProgress(), startNew);
  });
  render();

  return () => {
    if (frame !== null) cancelAnimationFrame(frame);
    window.removeEventListener('keydown', onKey);
    document.removeEventListener('visibilitychange', onVisibility);
    save(STATE_KEY, state);
    container.replaceChildren();
  };
}
