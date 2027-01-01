// The ring in numbers. `turn` counts the steps since the start and never wraps around; between two cards it is a fraction.

/** The card in front after so many steps. */
export const frontOf = (turn: number, count: number) => ((turn % count) + count) % count;

/** Steps from the front to a card, the short way: negative = it stands on the left. */
export function stepsTo(index: number, turn: number, count: number): number {
  const ahead = frontOf(index - turn, count);
  return ahead > count / 2 ? ahead - count : ahead;
}

/**
 * Where the ring comes to rest after a drag. `distance` and `speed` (px, px per ms) are of the finger,
 * `width` is the distance of one step. Speed helps it over to the next card, and a short flick moves one.
 */
export function restAfterDrag(turn: number, distance: number, speed: number, width: number): number {
  const push = Math.max(-0.3, Math.min(0.3, speed * 0.4));
  const start = Math.round(turn);
  const rest = Math.round(turn - distance / width - push);
  if (rest === start && Math.abs(speed) > 0.35 && Math.abs(distance) > 12) return start - Math.sign(distance);
  return Math.max(start - 3, Math.min(start + 3, rest));
}

/** Steps per second while the ring turns by itself: a card takes 4.6 s, slowest as it passes the front. It never stands still. */
export const paceAt = (turn: number) => 0.26 * (1 - 0.55 * Math.cos(2 * Math.PI * turn));

/** The light on a card: 1 in front, fading out over `reach` steps. */
export function lightAt(steps: number, reach: number): number {
  const near = Math.max(0, 1 - Math.abs(steps) / reach);
  return near * near * (3 - 2 * near);
}

/** How the whole ring leans after so many seconds, in degrees: its far side rises and sinks, its left and right in turn. */
export const swayAt = (seconds: number) => ({ tilt: 3.5 * Math.sin((2 * Math.PI * seconds) / 17), roll: 5 * Math.sin((2 * Math.PI * seconds) / 23) });

/** Where a card stands and how it is lit. Cards turn a little with the ring, but never away from the visitor. */
export function placeOf(index: number, turn: number, count: number) {
  const steps = stepsTo(index, turn, count);
  const angle = (360 / count) * steps;
  const radians = (angle * Math.PI) / 180;
  // One card passes the light on to the next.
  const light = lightAt(steps, 0.8);
  return {
    angle,
    facing: 20 * Math.sin(radians),
    light,
    /** Of the one lamp, which is out when it changes from card to card. */
    glow: lightAt(steps, 0.5),
    scale: 0.9 + 0.1 * light,
    /** Darker towards the far side. */
    shade: (1 - light) * (0.3 + 0.2 * (1 - Math.cos(radians))),
  };
}
