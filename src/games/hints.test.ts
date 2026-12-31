// The Hint on the two-player board and card games that teach strategy by rules of thumb
// (docs/DESIGN.md, "Coaching"): it shows on your turn, marks the play, says why, and
// clears once you've played.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeContainer, track } from '../test/helpers';
import { mount as checkers } from './checkers/index';
import { mount as dots } from './dots/index';
import { mount as fourinarow } from './fourinarow/index';
import { mount as gin } from './gin/index';
import { mount as mancala } from './mancala/index';
import { mount as rummy } from './rummy/index';

beforeEach(() => {
  vi.useFakeTimers();
});

describe.each([
  ['Four in a Row', fourinarow, /^Best: the dashed column\. The middle column/],
  ['Mancala', mancala, /^Best: the pit with the orange outline\. Its last seed lands in your store/],
  ['Dots and Boxes', dots, /^Best: the thick orange line\. It doesn’t draw the third side/],
  ['Checkers', checkers, /^Best: the move between the dashed squares\./],
  ['Gin Rummy', gin, /^Best: (Take the|<b>Draw|Draw)/],
  ['Rummy', rummy, /^Best: (Take the|Draw)/],
])('%s', (_name, mount, tip) => {
  it('gives a Hint on your turn that marks the play, says why, and clears once you play it', () => {
    const container = makeContainer();
    track(mount(container));
    const $ = (sel: string) => container.querySelector<HTMLElement>(sel);
    expect($('[data-tip]')).toBeNull();
    $('[data-hint]')!.click();
    expect($('[data-tip]')!.textContent).toMatch(tip);
    const marks = [...container.querySelectorAll<HTMLElement>('.hint')];
    expect(marks.length).toBeGreaterThan(0);
    marks.forEach((m) => m.click());
    // Checkers takes two taps: the piece, then the marked square it goes to.
    $('.hint.target')?.click();
    expect($('[data-tip]')).toBeNull();
  });
});
