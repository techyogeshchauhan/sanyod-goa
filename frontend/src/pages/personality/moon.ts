// The Moon's sign (Rashi) and Nakshatra at birth. Everything is worked out in the browser.
//
// Longitude of the Moon: J. Meeus, Astronomical Algorithms, 2nd ed., chapter 47 (error about 0.003°; the Moon
// moves that far in 20 seconds). Sidereal zodiac with the Lahiri ayanamsa, as in the Indian national calendar.
// Compared with Astrowala's engine (Skyfield, DE440) in tests/unit/moon.test.ts.

export type Planet = 'sun' | 'moon' | 'mars' | 'mercury' | 'jupiter' | 'venus' | 'saturn' | 'rahu' | 'ketu';

export interface BirthStar {
  /** Sidereal longitude of the Moon in degrees. */
  longitude: number;
  /** 0 = Mesha … 11 = Meena. */
  rashi: number;
  rashiLord: Planet;
  /** 0 = Ashwini … 26 = Revati. */
  nakshatra: number;
  nakshatraLord: Planet;
  pada: number;
  /** The neighbours, when the Moon stands so close to a border that a few minutes more or less change the result. */
  near: { rashi?: number; nakshatra?: number };
}

const RASHI_LORDS: Planet[] = ['mars', 'venus', 'mercury', 'moon', 'sun', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'saturn', 'jupiter'];
const NAKSHATRA_LORDS: Planet[] = ['ketu', 'venus', 'sun', 'moon', 'mars', 'rahu', 'jupiter', 'saturn', 'mercury'];
const NAKSHATRA_SPAN = 360 / 27;
/** Degrees to a border that count as close: the Moon needs about 15 minutes for them. */
const CLOSE = 0.14;

/** D, M, M', F and the sine coefficient in 0.000001° (Meeus, table 47.A). */
const TERMS = [
  [0, 0, 1, 0, 6288774], [2, 0, -1, 0, 1274027], [2, 0, 0, 0, 658314], [0, 0, 2, 0, 213618], [0, 1, 0, 0, -185116], [0, 0, 0, 2, -114332],
  [2, 0, -2, 0, 58793], [2, -1, -1, 0, 57066], [2, 0, 1, 0, 53322], [2, -1, 0, 0, 45758], [0, 1, -1, 0, -40923], [1, 0, 0, 0, -34720],
  [0, 1, 1, 0, -30383], [2, 0, 0, -2, 15327], [0, 0, 1, 2, -12528], [0, 0, 1, -2, 10980], [4, 0, -1, 0, 10675], [0, 0, 3, 0, 10034],
  [4, 0, -2, 0, 8548], [2, 1, -1, 0, -7888], [2, 1, 0, 0, -6766], [1, 0, -1, 0, -5163], [1, 1, 0, 0, 4987], [2, -1, 1, 0, 4036],
  [2, 0, 2, 0, 3994], [4, 0, 0, 0, 3861], [2, 0, -3, 0, 3665], [0, 1, -2, 0, -2689], [2, 0, -1, 2, -2602], [2, -1, -2, 0, 2390],
  [1, 0, 1, 0, -2348], [2, -2, 0, 0, 2236], [0, 1, 2, 0, -2120], [0, 2, 0, 0, -2069], [2, -2, -1, 0, 2048], [2, 0, 1, -2, -1773],
  [2, 0, 0, 2, -1595], [4, -1, -1, 0, 1215], [0, 0, 2, 2, -1110], [3, 0, -1, 0, -892], [2, 1, 1, 0, -810], [4, -1, -2, 0, 759],
  [0, 2, -1, 0, -713], [2, 2, -1, 0, -700], [2, 1, -2, 0, 691], [2, -1, 0, -2, 596], [4, 0, 1, 0, 549], [0, 0, 4, 0, 537],
  [4, -1, 0, 0, 520], [1, 0, -2, 0, -487], [2, 1, 0, -2, -399], [0, 0, 2, -2, -381], [1, 1, 1, 0, 351], [3, 0, -2, 0, -340],
  [4, 0, -3, 0, 330], [2, -1, 2, 0, 327], [0, 2, 1, 0, -323], [1, 1, -1, 0, 299], [2, 0, 3, 0, 294],
] as const;

const sin = (degrees: number) => Math.sin((degrees * Math.PI) / 180);
const turn = (degrees: number) => ((degrees % 360) + 360) % 360;

/** Seconds between clock time (UT) and the even time of the formulas, every ten years from 1900. */
const DELTA_T = [-3, 10, 21, 24, 24, 29, 33, 40, 51, 57, 64, 66, 69, 70];
function deltaT(ms: number): number {
  const at = Math.min(Math.max((ms - Date.UTC(1900, 0, 1)) / (3652.425 * 86_400_000), 0), DELTA_T.length - 1);
  const i = Math.min(Math.floor(at), DELTA_T.length - 2);
  return DELTA_T[i]! + (DELTA_T[i + 1]! - DELTA_T[i]!) * (at - i);
}

/** Sidereal (Lahiri) longitude of the Moon at a moment. */
export function moonLongitude(ms: number): number {
  const T = ((ms + deltaT(ms) * 1000) / 86_400_000 + 2440587.5 - 2451545) / 36525;
  const L = 218.3164477 + 481267.88123421 * T - 0.0015786 * T ** 2 + T ** 3 / 538841;
  const D = 297.8501921 + 445267.1114034 * T - 0.0018819 * T ** 2 + T ** 3 / 545868;
  const M = 357.5291092 + 35999.0502909 * T - 0.0001536 * T ** 2;
  const N = 134.9633964 + 477198.8675055 * T + 0.0087414 * T ** 2 + T ** 3 / 69699;
  const F = 93.272095 + 483202.0175233 * T - 0.0036539 * T ** 2 - T ** 3 / 3526000;
  const E = 1 - 0.002516 * T - 0.0000074 * T ** 2;
  let sum = 3958 * sin(119.75 + 131.849 * T) + 1962 * sin(L - F) + 318 * sin(53.09 + 479264.29 * T);
  for (const [d, m, n, f, c] of TERMS) sum += c * E ** Math.abs(m) * sin(d * D + m * M + n * N + f * F);
  // Counted from the mean equinox, like the ayanamsa, so nutation cancels out.
  const ayanamsa = 23.857092 + (5028.796195 * T + 1.1054348 * T ** 2) / 3600;
  return turn(L + sum / 1_000_000 - ayanamsa);
}

/** The neighbour across the nearest border of equal parts, when that border is close. */
function neighbour(longitude: number, span: number, parts: number): number | undefined {
  const i = Math.floor(longitude / span);
  const into = longitude - i * span;
  if (into < CLOSE) return (i + parts - 1) % parts;
  if (span - into < CLOSE) return (i + 1) % parts;
  return undefined;
}

export function birthStar(ms: number): BirthStar {
  const longitude = moonLongitude(ms);
  const rashi = Math.floor(longitude / 30);
  const nakshatra = Math.min(Math.floor(longitude / NAKSHATRA_SPAN), 26);
  return {
    longitude,
    rashi,
    rashiLord: RASHI_LORDS[rashi]!,
    nakshatra,
    nakshatraLord: NAKSHATRA_LORDS[nakshatra % 9]!,
    pada: Math.min(Math.floor((longitude - nakshatra * NAKSHATRA_SPAN) / (NAKSHATRA_SPAN / 4)) + 1, 4),
    near: { rashi: neighbour(longitude, 30, 12), nakshatra: neighbour(longitude, NAKSHATRA_SPAN, 27) },
  };
}

/** Milliseconds by which the clocks of a time zone were ahead of UT at a moment. */
function offsetAt(ms: number, zone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(ms);
  const n = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  return Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second')) - Math.floor(ms / 1000) * 1000;
}

/** The moment of a local date ("1990-05-17") and time ("06:30"), with the clock rules that applied there then. */
export function momentOf(date: string, time: string, zone: string): number {
  const local = Date.parse(`${date}T${time.slice(0, 5)}:00Z`);
  const guess = local - offsetAt(local, zone);
  return local - offsetAt(guess, zone);
}
