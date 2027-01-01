import { describe, expect, it } from 'vitest';
import { frontOf, lightAt, paceAt, placeOf, restAfterDrag, stepsTo } from '@/components/videos/ring';
import { clock } from '@/utils/format';

describe('the ring of videos', () => {
  it('knows the card in front, however far it has turned', () => {
    expect([0, 1, 8, 9, 31, -1, -10].map((turn) => frontOf(turn, 9))).toEqual([0, 1, 8, 0, 4, 8, 8]);
  });

  it('takes the short way to a card', () => {
    expect(Array.from({ length: 9 }, (_, i) => stepsTo(i, 0, 9))).toEqual([0, 1, 2, 3, 4, -4, -3, -2, -1]);
    expect(stepsTo(0, 8, 9)).toBe(1);
    expect(stepsTo(8, -9, 9)).toBe(-1);
    // Wherever it stands, the steps lead to that card.
    for (const count of [3, 4, 5, 9]) {
      for (let turn = -12; turn <= 12; turn++) {
        for (let i = 0; i < count; i++) {
          const steps = stepsTo(i, turn, count);
          expect(frontOf(turn + steps, count)).toBe(i);
          expect(Math.abs(steps)).toBeLessThanOrEqual(count / 2);
        }
      }
    }
  });

  it('settles on a card after a drag', () => {
    const width = 200;
    expect(restAfterDrag(4, -210, 0, width)).toBe(5);
    expect(restAfterDrag(4, 210, 0, width)).toBe(3);
    // Too short: back to the same card.
    expect(restAfterDrag(4, -60, 0, width)).toBe(4);
    // A fast swipe over a little more than one card moves one.
    expect(restAfterDrag(4, -230, -1.6, width)).toBe(5);
    // A flick moves one card, a wild one not more than three.
    expect(restAfterDrag(4, -30, -0.4, width)).toBe(5);
    expect(restAfterDrag(4, 900, 9, width)).toBe(1);
    // The finger came back before it let go.
    expect(restAfterDrag(4, 0, 0, width)).toBe(4);
    // Caught between two cards: it goes to the nearer one, and a flick still moves on.
    expect(restAfterDrag(3.4, -80, 0, width)).toBe(4);
    expect(restAfterDrag(3.4, 30, 0.4, width)).toBe(2);
  });

  it('never stands still while it turns by itself', () => {
    let turn = 0;
    let seconds = 0;
    for (; turn < 9; seconds += 0.01) {
      expect(paceAt(turn)).toBeGreaterThan(0.1);
      turn += paceAt(turn) * 0.01;
    }
    expect(seconds / 9).toBeCloseTo(4.6, 0);
    expect(paceAt(3)).toBeLessThan(paceAt(3.5));
  });

  it('lights the card in front and darkens the others towards the far side', () => {
    expect([0, 0.8, -0.8, 3].map((steps) => lightAt(steps, 0.8))).toEqual([1, 0, 0, 0]);
    const [front, next, far] = [placeOf(2, 11, 9), placeOf(3, 11, 9), placeOf(6, 11, 9)];
    expect(front).toMatchObject({ angle: 0, light: 1, glow: 1, scale: 1, shade: 0 });
    expect(next).toMatchObject({ angle: 40, light: 0 });
    expect(next.shade).toBeGreaterThan(0.3);
    expect(far.shade).toBeGreaterThan(next.shade);
    // No jump anywhere on the way round.
    for (let turn = 0; turn < 9; turn += 0.01) {
      const [a, b] = [placeOf(4, turn, 9), placeOf(4, turn + 0.01, 9)];
      expect(Math.abs(a.light - b.light) + Math.abs(a.shade - b.shade) + Math.abs(a.facing - b.facing) / 20).toBeLessThan(0.1);
    }
  });
});

it('shows the length of a video as a clock', () => {
  expect([0, 6.9, 59, 60, 2845, 3599, 3600, 4689].map(clock)).toEqual(['0:00', '0:06', '0:59', '1:00', '47:25', '59:59', '1:00:00', '1:18:09']);
  expect([null, undefined, NaN, Infinity].map(clock)).toEqual(['', '', '', '']);
});
