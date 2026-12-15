import { describe, expect, it } from 'vitest';
import { seededRng } from '../../core/random';
import {
  BASE_X, BASE_Y, BLAST_R, CITY_BONUS, CITY_X, CITY_Y, GROW, HOLD, LOWEST_SHOT, ROCKET_POINTS, SHOT_BONUS, SHOT_SPEED, SHRINK, W, blastRadius, fire, isValidState,
  newGame, rocketsFor, shotsFor, speedFor, startWave, step, type State,
} from './logic';

const rng = seededRng(1);

/** A wave under way with nothing more to come, and the given things in the air. */
function playing(extra: Partial<State> = {}): State {
  return { ...startWave(newGame()), toCome: 0, ...extra };
}

describe('Missile Defense waves', () => {
  it('waits for you to start each wave, then gives you its shots and rockets', () => {
    const s = newGame();
    expect(s.phase).toBe('ready');
    expect(step(s, 1, 40, rng).state).toBe(s); // nothing moves while waiting
    const w = startWave(s);
    expect(w).toMatchObject({ phase: 'playing', shots: shotsFor(1), toCome: rocketsFor(1) });
    expect(startWave(w)).toBe(w);
    expect(rocketsFor(2)).toBeGreaterThan(rocketsFor(1));
    expect(shotsFor(1)).toBeGreaterThan(rocketsFor(1));
    expect(speedFor(40, 1)).toBe(40);
    expect(speedFor(40, 3)).toBeGreaterThan(speedFor(40, 2));
  });

  it('sends rockets from the top toward cities still standing', () => {
    let s: State = { ...startWave(newGame()), cities: [false, false, true, false, false, false] };
    for (let i = 0; i < 300; i++) s = step(s, 1 / 30, 40, rng).state;
    expect(s.toCome).toBeLessThan(rocketsFor(1));
    expect(s.rockets.length).toBeGreaterThan(0);
    for (const r of s.rockets) {
      expect(r.y0).toBe(0);
      expect(r.city).toBe(2);
    }
  });

  it('a rocket that lands takes its city; losing them all ends the game', () => {
    const s = playing({ rockets: [{ x0: CITY_X[1], y0: 0, x: CITY_X[1], y: CITY_Y - 5, city: 1 }] });
    const { state, events } = step(s, 0.5, 40, rng);
    expect(events.hit).toEqual([1]);
    expect(state.cities[1]).toBe(false);
    const last = playing({ cities: [true, false, false, false, false, false], rockets: [{ x0: CITY_X[0], y0: 0, x: CITY_X[0], y: CITY_Y - 5, city: 0 }] });
    const end = step(last, 0.5, 40, rng);
    expect(end.state.phase).toBe('over');
    expect(end.state.rockets).toEqual([]);
    expect(isValidState(end.state)).toBe(true);
    expect(step(end.state, 1, 40, rng).state).toBe(end.state);
    expect(fire(end.state, 100, 100)).toBe(end.state);
  });

  it('a rocket landing on a city already gone does no more harm', () => {
    const s = playing({ cities: [true, false, true, true, true, true], rockets: [{ x0: CITY_X[1], y0: 0, x: CITY_X[1], y: CITY_Y - 5, city: 1 }] });
    const { events } = step(s, 0.5, 40, rng);
    expect(events.hit).toEqual([]);
  });

  it('the wave ends when the last rocket is gone, with a bonus for cities and shots left', () => {
    const s = playing({ shots: 4, cities: [true, true, false, true, true, true] });
    const { state, events } = step(s, 0.1, 40, rng);
    expect(events.cleared).toEqual({ bonus: 5 * CITY_BONUS + 4 * SHOT_BONUS, rebuilt: null });
    expect(state).toMatchObject({ wave: 2, phase: 'ready', shots: 0, score: 5 * CITY_BONUS + 4 * SHOT_BONUS });
    expect(state.cities[2]).toBe(false);
    expect(isValidState(state)).toBe(true);
  });

  it('every third wave rebuilds a lost city', () => {
    const s = playing({ wave: 3, shots: 0, cities: [true, false, false, true, true, true] });
    const { state, events } = step(s, 0.1, 40, rng);
    expect(events.cleared!.rebuilt).toBe(1);
    expect(state.cities).toEqual([true, true, false, true, true, true]);
    const full = step(playing({ wave: 3, shots: 0 }), 0.1, 40, rng);
    expect(full.events.cleared!.rebuilt).toBeNull();
  });
});

describe('Missile Defense shots and bursts', () => {
  it('a shot flies from the launcher to where you tapped, never below the line, and bursts there', () => {
    const s = fire(playing({ rockets: [{ x0: 10, y0: 0, x: 10, y: 0, city: 0 }] }), 500, 390);
    expect(s.shots).toBe(shotsFor(1) - 1);
    expect(s.flying).toEqual([{ x: BASE_X, y: BASE_Y, tx: W, ty: LOWEST_SHOT }]);
    const far = Math.hypot(W - BASE_X, LOWEST_SHOT - BASE_Y);
    const there = step(s, far / SHOT_SPEED + 0.02, 1, rng).state;
    expect(there.flying).toEqual([]);
    expect(there.blasts).toHaveLength(1);
    expect(there.blasts[0]).toMatchObject({ x: W, y: LOWEST_SHOT });
    expect(fire(playing({ shots: 0 }), 100, 100).flying).toEqual([]);
    expect(fire(newGame(), 100, 100).flying).toEqual([]); // not started
  });

  it('bursts grow, hold, then shrink away', () => {
    expect(blastRadius(0)).toBe(0);
    expect(blastRadius(GROW / 2)).toBeCloseTo(BLAST_R / 2);
    expect(blastRadius(GROW + HOLD / 2)).toBe(BLAST_R);
    expect(blastRadius(GROW + HOLD + SHRINK / 2)).toBeCloseTo(BLAST_R / 2);
    expect(blastRadius(GROW + HOLD + SHRINK + 1)).toBe(0);
    const gone = step(playing({ blasts: [{ x: 100, y: 100, t: GROW + HOLD + SHRINK - 0.01 }], rockets: [{ x0: 10, y0: 0, x: 10, y: 0, city: 0 }] }), 0.05, 1, rng);
    expect(gone.state.blasts).toEqual([]);
  });

  it('a rocket in a burst is destroyed, scores, and bursts too, setting off a chain', () => {
    const s = playing({
      blasts: [{ x: 70, y: 100, t: GROW }],
      rockets: [
        { x0: 90, y0: 0, x: 90, y: 105, city: 2 },
        { x0: 112, y0: 0, x: 112, y: 110, city: 3 }, // beside the first: its burst catches this one
        { x0: 250, y0: 0, x: 250, y: 50, city: 5 }, // far away
      ],
    });
    let { state, events } = step(s, 1 / 60, 1, rng);
    expect(events.destroyed).toBe(1);
    expect(state.score).toBe(ROCKET_POINTS);
    for (let i = 0; i < 30 && state.rockets.length > 1; i++) ({ state, events } = step(state, 1 / 60, 1, rng));
    expect(state.rockets).toHaveLength(1);
    expect(state.score).toBe(2 * ROCKET_POINTS);
  });
});

describe('Missile Defense saved games', () => {
  it('accepts real games, and survives saving', () => {
    let s = startWave(newGame());
    s = fire(s, 100, 100);
    for (let i = 0; i < 120; i++) s = step(s, 1 / 30, 40, rng).state;
    expect(isValidState(JSON.parse(JSON.stringify(s)))).toBe(true);
    expect(isValidState(newGame())).toBe(true);
  });

  const s = playing();
  it.each([
    ['nothing', null],
    ['a bad wave', { wave: 0 }],
    ['a bad score', { score: 7 }],
    ['a bad phase', { phase: 'won' }],
    ['the wrong number of cities', { cities: [true] }],
    ['no cities, but not over', { cities: Array(6).fill(false) }],
    ['over, with cities', { phase: 'over' }],
    ['too many shots', { shots: 999 }],
    ['too many rockets to come', { toCome: 999 }],
    ['a broken timer', { nextIn: null }],
    ['a rocket off the board', { rockets: [{ x0: 0, y0: 0, x: -5, y: 0, city: 0 }] }],
    ['a rocket for no city', { rockets: [{ x0: 0, y0: 0, x: 0, y: 0, city: 6 }] }],
    ['a broken shot', { flying: [null] }],
    ['a broken burst', { blasts: [{ x: 1, y: 1, t: -1 }] }],
    ['rockets while waiting', { phase: 'ready', rockets: [{ x0: 0, y0: 0, x: 0, y: 0, city: 0 }] }],
  ])('rejects %s', (_, change) => {
    expect(isValidState(change === null ? null : { ...s, ...change })).toBe(false);
  });
});
