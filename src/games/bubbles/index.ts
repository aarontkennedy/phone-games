import { load, save } from '../../core/storage';
import { confirmNew, hideOverlay, showOverlay } from '../../core/ui';
import {
  D, H, LAUNCH_X, LAUNCH_Y, MAX_AIM, R, ROWS, ROW_H, W, aimAt, center, clampAim, hint, isValidState, newGame, rowEvery, shoot, swapNext, trace,
  type State, type Tip,
} from './logic';
import './style.css';

const STATE_KEY = 'bubbles:state';
const BEST_KEY = 'bubbles:best';
/** How fast a shot flies, in board units a second. */
export const SHOT_SPEED = 1400;
/** How fast the arrow buttons and keys turn the aim, in radians a second. */
export const AIM_SPEED = 1.2;
/** How long popped and falling bubbles take to go. */
export const POP_MS = 300;

/** Each kind of bubble has its own mark as well as its own color. */
const KINDS: [name: string, mark: string][] = [
  ['red circle', '<circle cx="12" cy="12" r="7"/>'],
  ['blue square', '<rect x="5" y="5" width="14" height="14" rx="2"/>'],
  ['green diamond', '<path d="M12 3l9 9-9 9-9-9z"/>'],
  ['amber triangle', '<path d="M12 4l9 16H3z"/>'],
  ['purple hexagon', '<path d="M7.5 4h9l4.5 8-4.5 8h-9L3 12z"/>'],
  ['pink cross', '<path d="M9.5 4h5v5.5H20v5h-5.5V20h-5v-5.5H4v-5h5.5z"/>'],
];

const bubble = (kind: number, x: number, y: number, cls = '') =>
  `<g class="bb-bubble ${cls}" style="transform-origin:${x}px ${y}px"><circle cx="${x}" cy="${y}" r="${R - 1}" class="bb-k${kind}"/>` +
  `<g class="bb-mark" transform="translate(${x - 10} ${y - 10}) scale(${20 / 24})">${KINDS[kind][1]}</g></g>`;

const pct = (n: number, of: number) => `${(n / of) * 100}%`;

const arrow = (dir: 'left' | 'right', label: string) =>
  `<button class="btn secondary bb-arrow" data-hold="${dir}" aria-label="${label}"><svg viewBox="0 0 24 24" class="bb-${dir}" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>`;

/** The point `along` board units down a path of straight lines. */
function pointOn(path: [number, number][], along: number): [number, number] {
  let left = along;
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1];
    const [bx, by] = path[i];
    const len = Math.hypot(bx - ax, by - ay);
    if (left <= len) return [ax + ((bx - ax) * left) / len, ay + ((by - ay) * left) / len];
    left -= len;
  }
  return path.at(-1)!;
}

const lengthOf = (path: [number, number][]) => path.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - path[i][0], y - path[i][1]), 0);

interface Flying {
  path: [number, number][];
  length: number;
  travelled: number;
  kind: number;
  /** The board as it was, shown until the bubble lands. */
  before: State;
  popped: number[];
  dropped: number[];
}

export function mount(container: HTMLElement): () => void {
  const saved = load<unknown>(STATE_KEY, null);
  let state: State = isValidState(saved) ? saved : newGame();
  let best = Math.max(load<number>(BEST_KEY, 0), state.score);
  let aim = 0;
  let tip: Tip | null = null;
  let note = '';
  let flying: Flying | null = null;
  /** Bubbles on their way out after a shot, drawn over the board for a moment. */
  let leaving = '';
  let leaveTimer: ReturnType<typeof setTimeout> | null = null;
  /** Which way an arrow button or key is turning the aim: -1, 0 or 1. */
  let hold = 0;
  let frame: number | null = null;
  let last: number | null = null;

  container.innerHTML = `
    <div class="screen bb">
      <div class="stats">
        <div class="stat"><small>Score</small><b data-score></b></div>
        <div class="stat"><small>Level</small><b data-level></b></div>
        <button class="btn" data-new>New</button>
        <div class="stat"><small>Best</small><b data-best></b></div>
      </div>
      <div class="board-frame bb-board" data-board role="img" aria-label="The bubbles, and the one waiting to be shot">
        <div class="bb-field" data-field>
          <svg viewBox="0 0 ${W} ${H}" aria-hidden="true">
            <line class="bb-limit" x1="0" x2="${W}" y1="${R + (ROWS - 1) * ROW_H - R}" y2="${R + (ROWS - 1) * ROW_H - R}"/>
            <g data-bubbles></g>
            <polyline class="bb-aim" data-aim/>
            <g data-shooter></g>
            <g data-leaving></g>
          </svg>
          <button class="bb-next" data-swap style="left:${pct(LAUNCH_X + 2.2 * D - D * 0.7, W)};top:${pct(LAUNCH_Y - D * 0.7, H)};width:${pct(D * 1.4, W)};height:${pct(D * 1.4, H)}"></button>
        </div>
      </div>
      <p class="status-line" data-status aria-live="polite"></p>
      <div class="controls">
        <button class="btn secondary" data-hint>Hint</button>
        ${arrow('left', 'Aim left')}
        <button class="btn" data-shoot>Shoot</button>
        ${arrow('right', 'Aim right')}
      </div>
    </div>`;

  const boardEl = container.querySelector<HTMLElement>('[data-board]')!;
  const fieldEl = container.querySelector<HTMLElement>('[data-field]')!;
  const bubblesEl = container.querySelector('[data-bubbles]')!;
  const aimEl = container.querySelector('[data-aim]')!;
  const shooterEl = container.querySelector('[data-shooter]')!;
  const leavingEl = container.querySelector('[data-leaving]')!;
  const swapBtn = container.querySelector<HTMLButtonElement>('[data-swap]')!;
  const statusEl = container.querySelector<HTMLElement>('[data-status]')!;
  const hintBtn = container.querySelector<HTMLButtonElement>('[data-hint]')!;
  const shootBtn = container.querySelector<HTMLButtonElement>('[data-shoot]')!;

  /** The aim line and the waiting bubble; cheap enough for every frame. */
  function place() {
    if (flying) {
      const [x, y] = pointOn(flying.path, flying.travelled);
      shooterEl.innerHTML = bubble(flying.kind, x, y);
      aimEl.setAttribute('points', '');
      return;
    }
    shooterEl.innerHTML = state.over ? '' : bubble(state.current, LAUNCH_X, LAUNCH_Y);
    aimEl.setAttribute('points', state.over ? '' : trace(state, aim).path.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' '));
  }

  function render() {
    const shown = flying ? flying.before : state;
    bubblesEl.innerHTML = shown.cells.map((k, i) => (k >= 0 ? bubble(k, ...center(i, shown.shift)) : '')).join('');
    leavingEl.innerHTML = leaving;
    place();
    container.querySelector('[data-score]')!.textContent = String(state.score);
    container.querySelector('[data-level]')!.textContent = String(state.level);
    container.querySelector('[data-best]')!.textContent = String(best);
    swapBtn.innerHTML = `<svg viewBox="${-R} ${-R} ${D} ${D}" aria-hidden="true">${bubble(state.next, 0, 0)}</svg>`;
    swapBtn.setAttribute('aria-label', `Swap for the next bubble, a ${KINDS[state.next][0]}`);
    swapBtn.disabled = hintBtn.disabled = shootBtn.disabled = state.over || flying !== null;
    swapBtn.hidden = state.over;
    statusEl.textContent = statusText();
    if (state.over && !flying) showOverlay(boardEl, 'Game over', [['Play again', startNew]]);
    else hideOverlay(boardEl);
  }

  function statusText(): string {
    if (state.over) return `The bubbles reached the line. Score ${state.score}, on level ${state.level}.`;
    if (tip) return tip.swap ? 'Hint: swap bubbles, then shoot along the dotted line.' : 'Hint: shoot along the dotted line.';
    const left = rowEvery(state.level) - state.misses;
    return `${note}Drag to aim, let go to shoot. A new row after ${left} miss${left === 1 ? '' : 'es'}.`;
  }

  function persist() {
    if (state.score > best) {
      best = state.score;
      save(BEST_KEY, best);
    }
    save(STATE_KEY, state);
  }

  function fire() {
    if (state.over || flying) return;
    const shot = shoot(state, aim)!;
    const path = shot.path;
    flying = { path, length: lengthOf(path), travelled: 0, kind: state.current, before: state, popped: shot.popped, dropped: shot.dropped };
    const points = shot.state.score - state.score;
    note = shot.cleared
      ? `Board cleared! +${points}. `
      : shot.popped.length
        ? `Popped ${shot.popped.length}${shot.dropped.length ? `, dropped ${shot.dropped.length}` : ''}: +${points}. `
        : shot.added
          ? 'A new row came down. '
          : '';
    tip = null;
    state = shot.state;
    persist();
    render();
    run();
  }

  function land() {
    const f = flying!;
    flying = null;
    const shift = f.before.shift;
    // The landed bubble isn't on the old board: it pops in its own colour.
    const kindAt = (i: number) => (f.before.cells[i] >= 0 ? f.before.cells[i] : f.kind);
    leaving =
      f.popped.map((i) => bubble(kindAt(i), ...center(i, shift), 'bb-pop')).join('') +
      f.dropped.map((i) => bubble(kindAt(i), ...center(i, shift), 'bb-drop')).join('');
    if (leaving) {
      if (leaveTimer) clearTimeout(leaveTimer);
      leaveTimer = setTimeout(() => {
        leaveTimer = null;
        leaving = '';
        leavingEl.innerHTML = '';
      }, POP_MS);
    }
    if (f.popped.length || f.dropped.length) navigator.vibrate?.(15);
    render();
  }

  function loop(now: number) {
    frame = null;
    const seconds = last === null ? 0 : Math.min(Math.max((now - last) / 1000, 0), 0.05);
    last = now;
    if (flying) {
      flying.travelled += SHOT_SPEED * seconds;
      if (flying.travelled >= flying.length) land();
      else place();
    } else if (hold) {
      aim = clampAim(aim + hold * AIM_SPEED * seconds);
      tip = null;
      place();
      if (statusEl.textContent !== statusText()) statusEl.textContent = statusText();
    }
    run();
  }

  /** Keeps frames coming while a shot flies or the aim turns. */
  function run() {
    const moving = flying !== null || (hold !== 0 && !state.over);
    if (moving && frame === null) frame = requestAnimationFrame(loop);
    else if (!moving) {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      last = null;
    }
  }

  function startNew() {
    if (leaveTimer) clearTimeout(leaveTimer);
    leaveTimer = null;
    leaving = '';
    flying = null;
    tip = null;
    note = '';
    aim = 0;
    state = newGame();
    persist();
    render();
    run();
  }

  // Touch the board to aim at your finger; let go to shoot. Letting go below the
  // shooter, or sliding off the board, keeps the aim without shooting.
  let drag: number | null = null;
  const boardPoint = (e: MouseEvent): [number, number] | null => {
    const box = fieldEl.getBoundingClientRect();
    return box.width ? [((e.clientX - box.left) / box.width) * W, ((e.clientY - box.top) / box.height) * H] : null;
  };
  const aimFrom = (e: MouseEvent) => {
    const p = boardPoint(e);
    if (!p || p[1] > LAUNCH_Y) return false;
    aim = aimAt(p[0], p[1]);
    tip = null;
    place();
    statusEl.textContent = statusText();
    return true;
  };
  boardEl.addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest('.overlay, [data-swap]') || state.over || flying) return;
    drag = e.pointerId;
    aimFrom(e);
  });
  boardEl.addEventListener('pointermove', (e) => {
    if (drag === e.pointerId) aimFrom(e);
  });
  boardEl.addEventListener('pointerup', (e) => {
    if (drag !== e.pointerId) return;
    drag = null;
    if (aimFrom(e)) fire();
  });
  boardEl.addEventListener('pointercancel', () => {
    drag = null;
  });
  // A keyboard or screen reader "click" on the board shoots.
  boardEl.addEventListener('click', (e) => {
    if ((e as MouseEvent).detail === 0 && !(e.target as Element).closest('.overlay, [data-swap]')) fire();
  });

  swapBtn.addEventListener('click', () => {
    if (flying) return;
    state = swapNext(state);
    if (tip?.swap) tip = { ...tip, swap: false };
    persist();
    render();
  });
  shootBtn.addEventListener('click', fire);
  hintBtn.addEventListener('click', () => {
    tip = hint(state);
    if (tip) aim = tip.angle;
    render();
  });

  // The arrow buttons turn the aim while held.
  const controls = container.querySelector<HTMLElement>('.controls')!;
  controls.addEventListener('pointerdown', (e) => {
    const btn = (e.target as Element).closest<HTMLElement>('[data-hold]');
    if (!btn || state.over) return;
    hold = btn.dataset.hold === 'left' ? -1 : 1;
    run();
  });
  const release = () => {
    hold = 0;
    run();
  };
  controls.addEventListener('pointerup', release);
  controls.addEventListener('pointercancel', release);
  controls.addEventListener('pointerleave', release);
  // A keyboard click on an arrow button turns the aim a step.
  controls.addEventListener('click', (e) => {
    const btn = (e.target as Element).closest<HTMLElement>('[data-hold]');
    if (!btn || (e as MouseEvent).detail !== 0 || state.over) return;
    aim = clampAim(aim + (btn.dataset.hold === 'left' ? -1 : 1) * (MAX_AIM / 16));
    tip = null;
    render();
  });

  const KEYS: Record<string, number | undefined> = { ArrowLeft: -1, ArrowRight: 1, a: -1, d: 1 };
  const onKey = (e: KeyboardEvent) => {
    const dir = KEYS[e.key];
    if (e.type === 'keydown' && dir && !state.over) {
      e.preventDefault();
      hold = dir;
      run();
    } else if (e.type === 'keyup' && dir && dir === hold) release();
    else if (e.type === 'keydown' && (e.key === ' ' || e.key === 'ArrowUp')) {
      e.preventDefault();
      fire();
    }
  };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);

  const inProgress = () => (state.score > 0 || state.misses > 0) && !state.over;
  container.querySelector('[data-new]')!.addEventListener('click', () => confirmNew(inProgress(), startNew));

  render();

  return () => {
    if (frame !== null) cancelAnimationFrame(frame);
    if (leaveTimer) clearTimeout(leaveTimer);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('keyup', onKey);
    container.replaceChildren();
  };
}
