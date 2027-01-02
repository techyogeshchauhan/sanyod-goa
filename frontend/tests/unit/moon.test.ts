import { expect, it } from 'vitest';
import { birthStar, momentOf } from '@/pages/personality/moon';
import rows from './moon.fixture.json';

// Births with the values of Astrowala's engine (Skyfield with JPL's DE440, Lahiri ayanamsa): date, time, time
// zone, longitude of the Moon, Rashi, Nakshatra (both from 0), Pada. A sixth of them lies close to a border.
const births = rows as [string, string, string, number, number, number, number][];
const PADA = 360 / 108;

it('finds the same Moon, Rashi, Nakshatra and Pada as Astrowala', () => {
  for (const [date, time, zone, longitude, rashi, nakshatra, pada] of births) {
    const star = birthStar(momentOf(date, time, zone));
    const name = `${date} ${time} ${zone}`;
    const apart = Math.abs(((star.longitude - longitude + 540) % 360) - 180);
    expect(apart, name).toBeLessThan(0.01);
    expect({ rashi: star.rashi, nakshatra: star.nakshatra }, name).toEqual({ rashi, nakshatra });
    // Within 0.01° of a border between two Padas either side is right.
    const into = longitude % PADA;
    if (Math.min(into, PADA - into) > 0.01) expect(star.pada, name).toBe(pada);
  }
  expect(births.length).toBe(300);
});

it('warns only when the Moon stood close to a border', () => {
  let near = 0;
  for (const [date, time, zone, longitude, rashi, nakshatra] of births) {
    const star = birthStar(momentOf(date, time, zone));
    const check = (span: number, parts: number, own: number, other?: number) => {
      const into = longitude % span;
      const gap = Math.min(into, span - into);
      if (gap < 0.13) expect(other, `${date} ${time}`).toBe((own + (into < span / 2 ? parts - 1 : 1)) % parts);
      if (gap > 0.15) expect(other, `${date} ${time}`).toBeUndefined();
    };
    check(30, 12, rashi, star.near.rashi);
    check(360 / 27, 27, nakshatra, star.near.nakshatra);
    if (star.near.rashi !== undefined || star.near.nakshatra !== undefined) near++;
  }
  expect(near).toBeGreaterThan(30);
  expect(near).toBeLessThan(90);
});

it('uses the clock that applied at the place and time of birth', () => {
  const at = (date: string, time: string, zone: string) => new Date(momentOf(date, time, zone)).toISOString();
  expect(at('1990-05-17', '06:30', 'Asia/Kolkata')).toBe('1990-05-17T01:00:00.000Z');
  // India's clocks were an hour ahead during the war, London's are in summer.
  expect(at('1943-06-01', '12:00', 'Asia/Kolkata')).toBe('1943-06-01T05:30:00.000Z');
  expect(at('2000-07-01', '12:00', 'Europe/London')).toBe('2000-07-01T11:00:00.000Z');
  expect(at('2000-01-01', '12:00', 'Europe/London')).toBe('2000-01-01T12:00:00.000Z');
  // The hours around a change of the clocks (New York, 2 April 2000, 2:00 → 3:00).
  expect(at('2000-04-02', '01:30', 'America/New_York')).toBe('2000-04-02T06:30:00.000Z');
  expect(at('2000-04-02', '03:30', 'America/New_York')).toBe('2000-04-02T07:30:00.000Z');
});
