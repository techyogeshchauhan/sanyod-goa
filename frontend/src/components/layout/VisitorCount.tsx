import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { visitsApi } from '@/api/visits';
import { grouped, longDate } from '@/utils/format';

let counted = false;
/** The first call of a page load reports the visit; the later ones only ask for the number. */
async function loadVisitors() {
  if (!counted) {
    counted = true;
    try {
      return await visitsApi.count();
    } catch {
      // Not counted, but the number can still be shown.
    }
  }
  return visitsApi.get();
}

function useVisitors() {
  const { t } = useTranslation('layout');
  const { data } = useQuery({ queryKey: ['visitors'], queryFn: loadVisitors, staleTime: 60_000, refetchInterval: 60_000 });
  if (!data?.total) return null;
  // Noon, so that no time zone turns it into the day before.
  const label = data.since ? t('visitors.since', { date: longDate(`${data.since}T12:00:00`) }) : t('visitors.all');
  return { total: data.total, label };
}

const COUNT_MS = 1400;

/** A number that counts up to `value` once it is on the screen, and again when it changes. */
function CountUp({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const from = useRef(0);
  const [shown, setShown] = useState(0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!ref.current) return;
    const seen = new IntersectionObserver(([entry]) => entry?.isIntersecting && setVisible(true));
    seen.observe(ref.current);
    return () => seen.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    const start = from.current;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    let began: number | null = null;
    const step = (now: number) => {
      began ??= now;
      const part = still ? 1 : Math.min(1, (now - began) / COUNT_MS);
      from.current = Math.round(start + (value - start) * (1 - (1 - part) ** 3));
      setShown(from.current);
      if (part < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, visible]);

  return (
    <span ref={ref}>
      <span aria-hidden="true">{grouped(shown)}</span>
      <span className="visually-hidden">{grouped(value)}</span>
    </span>
  );
}

/** One line for the footer of every page. */
export function VisitorLine() {
  const visitors = useVisitors();
  if (!visitors) return null;
  return (
    <span className="visitor-line">
      <i className="fas fa-users me-2" aria-hidden="true"></i>
      {visitors.label}: <strong><CountUp value={visitors.total} /></strong>
    </span>
  );
}

/** The large number on the home page. */
export function VisitorBand() {
  const visitors = useVisitors();
  if (!visitors) return null;
  return (
    <section className="section section-sm section-ink">
      <div className="container">
        <div className="stat visitor-band">
          <div className="value"><CountUp value={visitors.total} /></div>
          <div className="label">{visitors.label}</div>
        </div>
      </div>
    </section>
  );
}
