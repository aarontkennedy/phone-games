import { describe, expect, it } from 'vitest';
import { type Rng } from '../../core/random';
import { stressRun, stressScreen } from '../../test/screen-stress';
import { nearlyFinished, simulate, type Simulation } from '../../test/simulate';
import { SPEEDS, mount } from './index';
import {
  BASE_X, BASE_Y, CITY_BONUS, CITY_X, CITY_Y, GROW, H, LOWEST_SHOT, ROCKET_POINTS, SHOT_BONUS, SHOT_SPEED, W, fire, isValidState, newGame, speedFor, startWave, step,
  type Events, type State,
} from './logic';

const FRAME = 1 / 60;
let last: Events | null = null;
/** Rockets already shot at, by where they came from. */
const claimed = new Set<number>();

/** Shoots at where each new rocket will be when the burst is up, a little off. */
function aimAll(s: State, speed: number, rng: Rng): State {
  for (const r of s.rockets) {
    if (claimed.has(r.x0) || r.y < 50) continue;
    claimed.add(r.x0);
    const len = Math.hypot(CITY_X[r.city] - r.x, CITY_Y - r.y);
    const vx = ((CITY_X[r.city] - r.x) / len) * speed;
    const vy = ((CITY_Y - r.y) / len) * speed;
    let t = 0.5;
    for (let k = 0; k < 4; k++) t = Math.hypot(r.x + vx * t - BASE_X, r.y + vy * t - BASE_Y) / SHOT_SPEED + GROW * 0.6;
    s = fire(s, r.x + vx * t + (rng() - 0.5) * 45, r.y + vy * t + (rng() - 0.5) * 45);
  }
  return s;
}

/** A player who shoots at every rocket, aiming ahead of it but a little off. Games mix the three speeds. */
const wholeGame: Pick<Simulation<State>, 'maxSteps' | 'start' | 'step' | 'isOver'> = {
  maxSteps: 200_000,
  start: () => {
    claimed.clear();
    return newGame();
  },
  step: (s, rng) => {
    last = { destroyed: 0, hit: [], cleared: null };
    if (s.phase === 'ready') return startWave(s);
    const speed = speedFor([SPEEDS.slow, SPEEDS.medium, SPEEDS.fast][s.wave % 3], s.wave);
    const out = step(aimAll(s, speed, rng), FRAME, speed, rng);
    last = out.events;
    return out.state;
  },
  isOver: (s) => s.phase === 'over',
};

describe('Missile Defense, many whole games', () => {
  it('rockets score 25, cities fall only when hit, waves end with their bonus, and everything stays on the board', () => {
    let waves = 0;
    let rebuilt = 0;
    const finished = simulate<State>({
      ...wholeGame,
      games: 30,
      isValid: isValidState,
      check: (prev, next) => {
        const { destroyed, hit, cleared } = last!;
        const standing = next.cities.filter(Boolean).length;
        const bonus = cleared ? standing * CITY_BONUS - (cleared.rebuilt === null ? 0 : CITY_BONUS) + prev.shots * SHOT_BONUS : 0;
        expect(next.score - prev.score).toBe(destroyed * ROCKET_POINTS + bonus);
        if (cleared) {
          waves++;
          expect(cleared.bonus).toBe(bonus);
          expect(next.wave).toBe(prev.wave + 1);
          if (cleared.rebuilt !== null) {
            rebuilt++;
            expect(prev.wave % 3).toBe(0);
            // Lost before, or hit in the wave's last moment.
            expect(!prev.cities[cleared.rebuilt] || hit.includes(cleared.rebuilt)).toBe(true);
          }
        }
        next.cities.forEach((up, i) => {
          if (up && !prev.cities[i]) expect(cleared?.rebuilt).toBe(i);
          if (!up && prev.cities[i]) expect(hit).toContain(i);
        });
        if (prev.phase === 'playing') expect(next.shots).toBeLessThanOrEqual(prev.shots);
        for (const r of next.rockets) {
          expect(r.x).toBeGreaterThanOrEqual(0);
          expect(r.x).toBeLessThanOrEqual(W);
          expect(r.y).toBeLessThanOrEqual(H);
        }
        for (const f of next.flying) expect(f.ty).toBeLessThanOrEqual(LOWEST_SHOT);
      },
      end: (s) => expect(s.cities.some(Boolean)).toBe(false),
    });
    expect(waves).toBeGreaterThan(90);
    expect(rebuilt).toBeGreaterThan(10);
    expect(finished.reduce((a, s) => a + s.score, 0) / finished.length).toBeGreaterThan(1500);
  }, 120_000);

  it.skipIf(!stressRun)('survives random tapping on the screen, and a finished game stays finished', () => {
    const { finishedSteps } = stressScreen({
      id: 'missiles',
      mount,
      isValid: isValidState,
      steps: 150,
      starts: nearlyFinished({ ...wholeGame, games: 2 }, 5),
      stepsFromStart: 30,
      isOver: wholeGame.isOver,
    });
    expect(finishedSteps).toBeGreaterThan(0);
  }, 120_000);
});
