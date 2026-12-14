import { mountAbout } from './about';
import { load, save, storageWorks } from './core/storage';
import { BACK_ICON, GEAR_ICON, INFO_ICON, NEW_ICON } from './core/icons';
import { closeConfirm, settingRow } from './core/ui';
import { getAppearance, setAppearance, type Appearance } from './core/theme';
import { reportProblem } from './report';
import { openShareSheet, shareLinks } from './share';
import { CATEGORIES, type GameMeta } from './core/game';
import { mostPlayed, recordPlay } from './plays';

// Top bar icons: flat line drawings in the link color. Share is three joined dots, not
// a square with an arrow, so it isn't confused with Safari's own Share button.
const SHARE_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 10.5l6.8-4M8.6 13.5l6.8 4"/></svg>';

/** Where a name too long for a tile on a small phone breaks (a soft hyphen). */
const BREAKS: Record<string, string> = { Backgammon: 'Back&shy;gammon' };

const card = (g: GameMeta) => `
  <a class="game-card" href="#/${g.id}">
    <span class="game-icon" aria-hidden="true">${g.icon}</span>
    <span class="game-title">${BREAKS[g.title] ?? g.title}</span>
  </a>`;

const grid = (list: GameMeta[]) => `<div class="home-grid">${list.map(card).join('')}</div>`;

/** A titled group of game cards on the home screen. */
const group = (id: string, title: string, list: GameMeta[]) => `
  <section class="home-group" aria-labelledby="group-${id}">
    <h2 id="group-${id}">${title}</h2>
    ${grid(list)}
  </section>`;

/** Which kind of game the home screen shows: 'all', or a category id. */
const TAB_KEY = 'home-tab';

/** The kinds of game that have any games, each with its games A to Z. */
const kindsOf = (games: GameMeta[]) =>
  CATEGORIES.map((c) => ({ ...c, list: games.filter((g) => g.category === c.id).sort((a, b) => a.title.localeCompare(b.title)) })).filter((c) => c.list.length);

/** The games for a tab: every group under All, otherwise just that one. */
function gameList(games: GameMeta[], tab: string): string {
  const kinds = kindsOf(games);
  const one = kinds.find((c) => c.id === tab);
  return one ? grid(one.list) : kinds.map((c) => group(c.id, c.title, c.list)).join('');
}

/**
 * Most played (once anything has been played), then a button for each kind of game, then
 * the games of the kind picked last time (All at first).
 */
export function homeGroups(games: GameMeta[]): string {
  const byId = new Map(games.map((g) => [g.id, g]));
  const top = mostPlayed(games.map((g) => g.id)).map((id) => byId.get(id)!);
  const kinds = kindsOf(games);
  const saved = load<string>(TAB_KEY, 'all');
  const shown = kinds.some((c) => c.id === saved) ? saved : 'all';
  const tab = (id: string, label: string) => `<button class="home-tab" data-tab="${id}" aria-pressed="${id === shown}">${label}</button>`;
  return (
    (top.length ? group('most-played', 'Most played', top) : '') +
    `<nav class="home-tabs" aria-label="Kinds of game">${tab('all', 'All')}${kinds.map((c) => tab(c.id, c.tab)).join('')}</nav>` +
    `<div class="home-list" data-list>${gameList(games, shown)}</div>`
  );
}

/** Shown on the home screen when the browser won't keep saved games. */
const NOT_SAVING = `<p class="notice" role="status">This browser isn’t saving your games, so they’ll be lost when you close it. Turning off private browsing, or allowing website data in your browser’s settings, usually fixes this.</p>`;

const list = (tag: string, items: string[]) => `<${tag}>${items.map((s) => `<li>${s}</li>`).join('')}</${tag}>`;

/** Full-screen How to play page, opened by the Rules button. */
function setUpHelp(root: HTMLElement, meta: GameMeta): void {
  const { goal, steps, tips, extra = '' } = meta.howToPlay;
  root.insertAdjacentHTML(
    'beforeend',
    `<div class="help prose" role="dialog" aria-modal="true" aria-labelledby="help-title" hidden>
      <header class="topbar sub help-bar">
        <button class="back top-icon" data-help-close aria-label="Back to the game">${BACK_ICON}</button>
        <h2 id="help-title" tabindex="-1">How to play ${meta.title}</h2>
      </header>
      <p><b>Goal:</b> ${goal}</p>
      ${list('ol', steps)}
      ${tips?.length ? `<h3>Tips</h3>${list('ul', tips)}` : ''}
      ${extra}
      <button class="btn" data-help-close>Got it</button>
    </div>`,
  );
  const panel = root.querySelector<HTMLElement>('.help')!;
  const openBtn = root.querySelector<HTMLButtonElement>('[data-help]')!;

  openBtn.addEventListener('click', () => {
    panel.hidden = false;
    panel.scrollTop = 0;
    panel.querySelector<HTMLElement>('h2')!.focus();
  });
  // The back arrow at the top and Got it at the bottom both close the rules.
  panel.querySelectorAll('[data-help-close]').forEach((btn) =>
    btn.addEventListener('click', () => {
      panel.hidden = true;
      openBtn.focus();
    }),
  );
}

/**
 * Settings panel, opened by the gear beside Rules. Only for games that have settings: the
 * game renders its rows (`settingsHtml` in src/core/ui.ts) and they're moved in here.
 */
function setUpSettings(root: HTMLElement, rows: HTMLElement): void {
  root.querySelector('[data-help]')!.insertAdjacentHTML(
    'beforebegin',
    `<button class="top-action top-icon" data-settings-open aria-haspopup="dialog" aria-label="Settings">${GEAR_ICON}</button>`,
  );
  root.insertAdjacentHTML(
    'beforeend',
    `<div class="help settings prose" role="dialog" aria-modal="true" aria-labelledby="settings-title" hidden>
      <header class="topbar sub help-bar">
        <button class="back top-icon" data-settings-close aria-label="Back to the game">${BACK_ICON}</button>
        <h2 id="settings-title" tabindex="-1">Settings</h2>
      </header>
      <button class="btn" data-settings-close>Done</button>
    </div>`,
  );
  const panel = root.querySelector<HTMLElement>('.settings')!;
  const openBtn = root.querySelector<HTMLButtonElement>('[data-settings-open]')!;
  panel.querySelector('.btn')!.before(rows);
  rows.hidden = false;

  openBtn.addEventListener('click', () => {
    panel.hidden = false;
    panel.scrollTop = 0;
    panel.querySelector<HTMLElement>('h2')!.focus();
  });
  panel.querySelectorAll('[data-settings-close]').forEach((btn) =>
    btn.addEventListener('click', () => {
      panel.hidden = true;
      openBtn.focus();
    }),
  );
}

/**
 * A game's New button moves from its stats row into the top bar as a circular-arrow icon,
 * leaving the stats more room. It's the same button, so the game's handler still works.
 */
function moveNewToTopBar(root: HTMLElement, btn: HTMLButtonElement): void {
  btn.className = 'top-action top-icon';
  btn.setAttribute('aria-label', 'New game');
  btn.innerHTML = NEW_ICON;
  root.querySelector('[data-help]')!.before(btn);
}

/**
 * Hash router: `#/` shows the game list, `#/about` the About page, `#/settings` the
 * app's settings (Appearance), and `#/<id>` opens a game. Returns a stop function.
 */
/** Reloading the page: replaceable in tests. */
export const page = { reload: () => location.reload() };

/** When the app last reloaded itself to fetch a game (so it does so once, not in a loop). */
const RELOAD_KEY = 'pg:reloaded-at';
function reloadedLongAgo(): boolean {
  try {
    return Date.now() - Number(sessionStorage.getItem(RELOAD_KEY) ?? 0) > 30_000;
  } catch {
    return false; // storage blocked: don't risk a loop
  }
}
function markReload() {
  try {
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    // Unreachable: reloadedLongAgo already found storage usable.
  }
}

export function startApp(root: HTMLElement, games: GameMeta[]): () => void {
  let cleanup: (() => void) | null = null;
  let navigation = 0;

  function renderHome() {
    const links = shareLinks();
    root.innerHTML = `
      <header class="topbar">
        <h1>Games</h1>
        <button class="top-action top-icon" data-share aria-label="Share" aria-expanded="false">${SHARE_ICON}</button>
        <a class="top-action top-icon" href="#/settings" aria-label="Settings">${GEAR_ICON}</a>
        <a class="top-action top-icon" href="#/about" aria-label="About">${INFO_ICON}</a>
      </header>
      <div class="share-menu" data-share-menu hidden>
        <a class="btn" href="${links.text}">Send a text</a>
        <a class="btn secondary" href="${links.email}">Send an email</a>
      </div>
      <main class="home">${storageWorks() ? '' : NOT_SAVING}${homeGroups(games)}</main>`;
    const main = root.querySelector<HTMLElement>('.home')!;
    main.querySelector('.home-tabs')!.addEventListener('click', (e) => {
      const tab = (e.target as Element).closest<HTMLButtonElement>('[data-tab]')?.dataset.tab;
      if (!tab) return;
      save(TAB_KEY, tab);
      main.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)));
      main.querySelector('[data-list]')!.innerHTML = gameList(games, tab);
      window.scrollTo({ top: 0 }); // back to Most played and the top of the new list
    });
    const shareBtn = root.querySelector<HTMLButtonElement>('[data-share]')!;
    const menu = root.querySelector<HTMLElement>('[data-share-menu]')!;
    shareBtn.addEventListener('click', async () => {
      if (await openShareSheet()) return;
      menu.hidden = !menu.hidden; // no share sheet: offer text and email links instead
      shareBtn.setAttribute('aria-expanded', String(!menu.hidden));
    });
  }

  function renderAbout() {
    root.innerHTML = `
      <header class="topbar sub">
        <a class="back top-icon" href="#/" aria-label="Back to games">${BACK_ICON}</a>
        <h1>About</h1>
      </header>
      <main class="about prose"></main>`;
    mountAbout(root.querySelector<HTMLElement>('.about')!);
  }

  function renderSettings() {
    const choices: [Appearance, string][] = [['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']];
    const now = getAppearance();
    root.innerHTML = `
      <header class="topbar sub">
        <a class="back top-icon" href="#/" aria-label="Back to games">${BACK_ICON}</a>
        <h1>Settings</h1>
      </header>
      <main class="app-settings settings-rows">${settingRow(
        'Appearance',
        choices.map(([id, label]) => `<button data-appearance="${id}" aria-pressed="${id === now}">${label}</button>`).join(''),
        'Automatic follows your phone’s light or dark mode.',
      )}</main>`;
    const buttons = root.querySelectorAll<HTMLButtonElement>('[data-appearance]');
    buttons.forEach((btn) =>
      btn.addEventListener('click', () => {
        setAppearance(btn.dataset.appearance as Appearance);
        buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      }),
    );
  }

  async function route() {
    const current = ++navigation;
    closeConfirm(); // a pending "Start a new game?" belongs to the game being left
    cleanup?.();
    cleanup = null;

    const id = location.hash.replace(/^#\/?/, '');
    if (id === 'about') {
      renderAbout();
      return;
    }
    if (id === 'settings') {
      renderSettings();
      return;
    }
    const meta = games.find((g) => g.id === id);
    if (!meta) {
      renderHome();
      return;
    }
    recordPlay(meta.id);

    root.innerHTML = `
      <header class="topbar game-bar">
        <a class="back top-icon" href="#/" aria-label="Back to games">${BACK_ICON}</a>
        <h1>${meta.title}</h1>
        <button class="top-action top-icon" data-help aria-haspopup="dialog" aria-label="Rules">${INFO_ICON}</button>
      </header>
      <main class="game"></main>`;
    const main = root.querySelector<HTMLElement>('.game')!;
    setUpHelp(root, meta);

    let module: Awaited<ReturnType<GameMeta['load']>>;
    try {
      module = await meta.load();
    } catch {
      if (current !== navigation) return;
      // Usually the app was just updated: this copy asks for the old version's game files,
      // which are gone. Reloading fetches the new version and opens the game (the address
      // still points to it). Once only, so a real problem can't reload over and over.
      if (navigator.onLine && reloadedLongAgo()) {
        markReload();
        page.reload();
        return;
      }
      main.innerHTML = `<p class="status-line">${
        navigator.onLine ? "Couldn't load this game. The app may have just updated: tap Reload." : "Couldn't load this game. Connect to the internet, then tap Reload."
      }</p><button class="btn load-retry" data-reload>Reload</button>`;
      main.querySelector('[data-reload]')!.addEventListener('click', () => page.reload());
      return;
    }
    if (current !== navigation) return; // user navigated away while loading
    try {
      cleanup = module.mount(main);
      const newBtn = main.querySelector<HTMLButtonElement>('.stats [data-new]');
      if (newBtn) moveNewToTopBar(root, newBtn);
      const rows = main.querySelector<HTMLElement>('[data-settings]');
      if (rows) setUpSettings(root, rows);
    } catch (error) {
      main.innerHTML = `<p class="status-line">This game couldn't start. Go back to Games and try again.</p>`;
      reportProblem(error);
    }
  }

  window.addEventListener('hashchange', route);
  route();

  return () => {
    window.removeEventListener('hashchange', route);
    navigation++;
    cleanup?.();
    cleanup = null;
  };
}
