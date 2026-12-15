// Missile Defense: rockets fall from the sky toward six cities. Tap the sky to send an
// interceptor from the launcher between them; where it arrives it bursts, and a burst
// destroys any rocket that flies into it. A destroyed rocket bursts too, so one good shot
// can set off a chain. Each wave brings more rockets, a little faster; cities left standing
// at the end of a wave earn a bonus, and every third wave rebuilds a lost one. Lose all six
// and the game is over. Positions are in board units (300 wide, 400 tall); the screen scales
// them. Pure functions: step() moves the game on by a slice of time.
import { randomInt, type Rng } from '../../core/random';

export const W = 300;
export const H = 400;
export const GROUND_Y = 380;
/** Where interceptors start: the top of the launcher. */
export const BASE_X = W / 2;
export const BASE_Y = 366;
/** The middles of the six cities, three each side of the launcher. */
export const CITY_X = [28, 70, 112, 188, 230, 272];
/** Where a rocket hits a city. */
export const CITY_Y = 370;
export const CITY_W = 30;
/** Interceptors can't burst lower than this: too near the ground. */
export const LOWEST_SHOT = 340;
export const SHOT_SPEED = 420;
/** A burst grows to this size, holds, then shrinks away. */
export const BLAST_R = 28;
export const GROW = 0.35;
export const HOLD = 0.25;
export const SHRINK = 0.4;
export const ROCKET_POINTS = 25;
export const CITY_BONUS = 100;
export const SHOT_BONUS = 5;
/** Each wave's rockets are this much faster than the last's. */
const PER_WAVE = 0.08;
/** The longest slice step() moves the game in at once, so nothing skips through a burst. */
const SLICE = 1 / 60;

export interface Rocket {
  /** Where it came from, for its trail. */
  x0: number;
  y0: number;
  x: number;
  y: number;
  /** The city it's heading for. */
  city: number;
}

export interface Shot {
  x: number;
  y: number;
  tx: number;
  ty: number;
}

export interface Blast {
  x: number;
  y: number;
  /** Seconds since it began. */
  t: number;
}

export interface State {
  wave: number;
  score: number;
  cities: boolean[];
  /** Interceptors left this wave. */
  shots: number;
  /** Rockets still to come this wave. */
  toCome: number;
  /** Seconds until the next one comes. */
  nextIn: number;
  rockets: Rocket[];
  flying: Shot[];
  blasts: Blast[];
  /** Waiting for you to start the wave; under way; or every city is gone. */
  phase: 'ready' | 'playing' | 'over';
}

export const rocketsFor = (wave: number): number => 6 + 2 * wave;
export const shotsFor = (wave: number): number => rocketsFor(wave) + 6;
/** Rockets' speed in units a second on a wave, from the base speed the player chose. */
export const speedFor = (base: number, wave: number): number => base * (1 + PER_WAVE * (wave - 1));
/** The average gap between rockets on a wave, in seconds. */
const gapFor = (wave: number) => Math.max(0.45, 1.7 - 0.12 * wave);

export function newGame(): State {
  return { wave: 1, score: 0, cities: Array<boolean>(6).fill(true), shots: 0, toCome: 0, nextIn: 0, rockets: [], flying: [], blasts: [], phase: 'ready' };
}

/** Begins the wave you were waiting on. */
export function startWave(s: State): State {
  if (s.phase !== 'ready') return s;
  return { ...s, phase: 'playing', shots: shotsFor(s.wave), toCome: rocketsFor(s.wave), nextIn: 0.8 };
}

/** Sends an interceptor toward (x, y), if there's one left. */
export function fire(s: State, x: number, y: number): State {
  if (s.phase !== 'playing' || s.shots === 0) return s;
  const tx = Math.min(Math.max(x, 0), W);
  const ty = Math.min(Math.max(y, 0), LOWEST_SHOT);
  return { ...s, shots: s.shots - 1, flying: [...s.flying, { x: BASE_X, y: BASE_Y, tx, ty }] };
}

/** How big a burst is, `t` seconds after it began; 0 once it's gone. */
export function blastRadius(t: number): number {
  if (t < GROW) return (BLAST_R * t) / GROW;
  if (t < GROW + HOLD) return BLAST_R;
  return Math.max(0, BLAST_R * (1 - (t - GROW - HOLD) / SHRINK));
}

/** What happened during a step, for the screen to say and show. */
export interface Events {
  destroyed: number;
  /** Cities hit. */
  hit: number[];
  /** The wave ended with cities standing: its bonus, and a city rebuilt, if any. */
  cleared: { bonus: number; rebuilt: number | null } | null;
}

/** Moves a point toward a target by up to `d`; returns it and whether it got there. */
function toward(x: number, y: number, tx: number, ty: number, d: number): [number, number, boolean] {
  const left = Math.hypot(tx - x, ty - y);
  if (left <= d) return [tx, ty, true];
  return [x + ((tx - x) * d) / left, y + ((ty - y) * d) / left, false];
}

/** Moves the game on by `seconds`, with rockets flying at `speed` units a second. */
export function step(s: State, seconds: number, speed: number, rng: Rng = Math.random): { state: State; events: Events } {
  const events: Events = { destroyed: 0, hit: [], cleared: null };
  if (s.phase !== 'playing') return { state: s, events };
  let { score, toCome, nextIn } = s;
  const cities = [...s.cities];
  let rockets = s.rockets.map((r) => ({ ...r }));
  let flying = s.flying.map((f) => ({ ...f }));
  let blasts = s.blasts.map((b) => ({ ...b }));
  let left = seconds;
  while (left > 0) {
    const dt = Math.min(left, SLICE);
    left -= dt;
    // A new rocket, from anywhere along the top, toward a city still standing.
    nextIn -= dt;
    if (toCome > 0 && nextIn <= 0) {
      const standing = cities.flatMap((up, i) => (up ? [i] : []));
      const x0 = 8 + rng() * (W - 16);
      rockets.push({ x0, y0: 0, x: x0, y: 0, city: standing[randomInt(standing.length, rng)] });
      toCome--;
      nextIn = gapFor(s.wave) * (0.4 + rng() * 1.2);
    }
    // Interceptors fly to where you tapped, and burst there.
    flying = flying.filter((f) => {
      const [x, y, there] = toward(f.x, f.y, f.tx, f.ty, SHOT_SPEED * dt);
      [f.x, f.y] = [x, y];
      if (there) blasts.push({ x, y, t: 0 });
      return !there;
    });
    for (const b of blasts) b.t += dt;
    blasts = blasts.filter((b) => b.t < GROW + HOLD + SHRINK);
    // Rockets fall; one in a burst is destroyed and bursts too, one that lands takes its city.
    rockets = rockets.filter((r) => {
      const [x, y, there] = toward(r.x, r.y, CITY_X[r.city], CITY_Y, speed * dt);
      [r.x, r.y] = [x, y];
      if (blasts.some((b) => Math.hypot(b.x - x, b.y - y) <= blastRadius(b.t))) {
        score += ROCKET_POINTS;
        events.destroyed++;
        blasts.push({ x, y, t: 0 });
        return false;
      }
      if (there) {
        if (cities[r.city]) events.hit.push(r.city);
        cities[r.city] = false;
        return false;
      }
      return true;
    });
    if (!cities.some(Boolean)) {
      return { state: { ...s, score, cities, toCome: 0, nextIn: 0, rockets: [], flying: [], blasts: [], phase: 'over' }, events };
    }
  }
  const done = toCome === 0 && !rockets.length && !flying.length && !blasts.length;
  if (!done) return { state: { ...s, score, cities, toCome, nextIn, rockets, flying, blasts }, events };
  // The wave is over: a bonus for each city standing and each interceptor left, and every
  // third wave a lost city rebuilt.
  const bonus = cities.filter(Boolean).length * CITY_BONUS + s.shots * SHOT_BONUS;
  const lost = cities.indexOf(false);
  const rebuilt = s.wave % 3 === 0 && lost >= 0 ? lost : null;
  if (rebuilt !== null) cities[rebuilt] = true;
  events.cleared = { bonus, rebuilt };
  return { state: { ...s, wave: s.wave + 1, score: score + bonus, cities, shots: 0, toCome: 0, nextIn: 0, rockets, flying, blasts, phase: 'ready' }, events };
}

const finite = (n: unknown) => typeof n === 'number' && Number.isFinite(n);
const inField = (x: unknown, y: unknown) => finite(x) && finite(y) && (x as number) >= 0 && (x as number) <= W && (y as number) >= 0 && (y as number) <= H;
const list = <T>(items: unknown, ok: (item: T) => boolean) => Array.isArray(items) && items.every((item) => item !== null && typeof item === 'object' && ok(item as T));

export function isValidState(s: unknown): s is State {
  const st = s as State | null;
  if (!st || !Number.isInteger(st.wave) || st.wave < 1 || !Number.isInteger(st.score) || st.score < 0 || st.score % 5 !== 0) return false;
  if (!['ready', 'playing', 'over'].includes(st.phase)) return false;
  if (!Array.isArray(st.cities) || st.cities.length !== CITY_X.length || !st.cities.every((c) => typeof c === 'boolean')) return false;
  if (st.cities.some(Boolean) === (st.phase === 'over')) return false;
  if (!Number.isInteger(st.shots) || st.shots < 0 || st.shots > shotsFor(st.wave)) return false;
  if (!Number.isInteger(st.toCome) || st.toCome < 0 || st.toCome > rocketsFor(st.wave) || !finite(st.nextIn)) return false;
  const rocketsOk = list<Rocket>(st.rockets, (r) => inField(r.x0, r.y0) && inField(r.x, r.y) && Number.isInteger(r.city) && r.city >= 0 && r.city < CITY_X.length);
  const flyingOk = list<Shot>(st.flying, (f) => inField(f.x, f.y) && inField(f.tx, f.ty));
  const blastsOk = list<Blast>(st.blasts, (b) => inField(b.x, b.y) && finite(b.t) && b.t >= 0);
  if (!rocketsOk || !flyingOk || !blastsOk) return false;
  // Waiting, or over: nothing still in the air but the last bursts fading.
  return st.phase === 'playing' || (st.rockets.length === 0 && st.flying.length === 0 && st.toCome === 0);
}
