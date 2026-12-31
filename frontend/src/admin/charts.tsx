import { useState, type KeyboardEvent, type ReactNode } from 'react';

export const dayText = (day: string, options: Intl.DateTimeFormatOptions) => new Date(`${day}T12:00:00`).toLocaleDateString('en-IN', options);
export const shortDay = (day: string) => dayText(day, { day: 'numeric', month: 'short' });
export const fullDay = (day: string) => dayText(day, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });

/** Round axis values (steps of 1, 2 or 5 times a power of ten) from 0 to at least `max`. */
function axisTicks(max: number): number[] {
  const rough = Math.max(1, max / 4);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((n) => n * power).find((n) => n >= rough) ?? rough;
  return Array.from({ length: Math.max(1, Math.ceil(max / step)) + 1 }, (_, i) => i * step);
}

export interface Bar {
  key: string;
  /** Under the bar; not every bar shows it (`tickEvery`). */
  tick: string;
  /** From the bottom up. The colours: main and new are indigo, back is teal. */
  parts: { value: number; tone: 'main' | 'new' | 'back' }[];
  /** Heading and lines of the box beside the bar. */
  title: string;
  tip: ReactNode;
}

/** Bars over time, one axis. Hover, touch or the arrow keys show the figures of one bar. */
export function BarChart({ bars, tickEvery, axis, label }: { bars: Bar[]; tickEvery: number; axis: (n: number) => string; label: string }) {
  const [active, setActive] = useState<number | null>(null);
  const total = (b: Bar) => b.parts.reduce((sum, p) => sum + p.value, 0);
  const ticks = axisTicks(Math.max(0, ...bars.map(total)));
  const top = ticks[ticks.length - 1] ?? 1;
  const height = (n: number) => `${(n / top) * 100}%`;
  const last = bars.length - 1;
  const at = active === null ? null : Math.min(active, last);
  const shown = at === null ? undefined : bars[at];

  function onKeyDown(e: KeyboardEvent) {
    const from = at ?? last;
    const to = { ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: last }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setActive(Math.min(last, Math.max(0, to)));
  }

  return (
    <div className="bars">
      <div className="bars-axis" aria-hidden="true">
        {ticks.map((n) => (
          <span key={n} style={{ bottom: height(n) }}>
            {axis(n)}
          </span>
        ))}
      </div>
      <div
        className="bars-plot"
        role="group"
        tabIndex={0}
        aria-label={`${label}. Use the left and right arrow keys to read each bar.`}
        onKeyDown={onKeyDown}
        onFocus={() => setActive((i) => i ?? last)}
        onBlur={() => setActive(null)}
        onMouseLeave={() => setActive(null)}
      >
        {ticks.map((n) => (
          <i key={n} className="bars-grid" style={{ bottom: height(n) }}></i>
        ))}
        {bars.map((b, i) => (
          <div key={b.key} className={`bars-slot${i === at ? ' active' : ''}`} onMouseEnter={() => setActive(i)}>
            {b.parts.map((p) => p.value > 0 && <i key={p.tone} className={`bars-bar ${p.tone}`} style={{ height: height(p.value) }}></i>)}
            {(last - i) % tickEvery === 0 && (
              <span className="bars-tick" aria-hidden="true">
                {b.tick}
              </span>
            )}
          </div>
        ))}
        <div className="bars-tip-area" role="status">
          {shown && at !== null && (
            <div className={`bars-tip${at > bars.length / 2 ? ' left' : ''}`} style={{ left: `${((at + 0.5) / bars.length) * 100}%` }}>
              <div className="bars-tip-title">{shown.title}</div>
              {shown.tip}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
