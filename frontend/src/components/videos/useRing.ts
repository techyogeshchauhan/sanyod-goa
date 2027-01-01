import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type PointerEvent } from 'react';
import type { VideoSummary } from '@shared/types/video';
import { frontOf, restAfterDrag, stepsTo } from './ring';
import { RingMotion } from './ringMotion';

/** After an arrow, a dot or a drag the ring rests this long, then it turns on. */
const REST_MS = 6000;
/** A pointer on a card holds the ring. One that does not move any more was only left there. */
const HOVER_MS = 5000;
/** Shorter movements are a tap. */
const DRAG_FROM = 8;

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The ring turns by itself all the time. It waits while somebody uses it, and stands still out of view, in a
 * hidden tab, while `busy` (a video is open), and after the pause button. With reduced motion it starts paused.
 */
export function useRing(videos: VideoSummary[], busy: boolean) {
  const count = videos.length;
  const ids = videos.map((v) => v.id).join();
  const stage = useRef<HTMLDivElement>(null);
  const motion = useRef<RingMotion | null>(null);
  /** Steps since the start to the card in front, or to the one that is coming there. */
  const [turn, setTurn] = useState(0);
  const latest = useRef(turn);
  latest.current = turn;
  const [paused, setPaused] = useState(reducedMotion);
  const [pointerOn, setPointerOn] = useState(false);
  const [keysOn, setKeysOn] = useState(false);
  const [resting, setResting] = useState(false);
  const [inView, setInView] = useState(false);
  const [lit, setLit] = useState(false);
  const [hidden, setHidden] = useState(() => document.hidden);
  const drag = useRef<{ id: number; x: number; from: number; lastX: number; lastTime: number; speed: number; moving: boolean } | null>(null);
  const dragged = useRef(false);
  const byPointer = useRef(false);
  const timers = useRef<{ rest?: number; hover?: number }>({});
  const awake = count > 1 && !paused && inView && !hidden && !busy;
  const turning = awake && !pointerOn && !keysOn && !resting;

  useLayoutEffect(() => {
    if (!stage.current) return;
    const ring = new RingMotion(stage.current, count, latest.current, setTurn);
    motion.current = ring;
    return () => ring.stop();
  }, [count, ids]);

  useEffect(() => motion.current?.run(turning, awake), [turning, awake, count, ids]);

  // The arrow keys take the focus along to the card that comes to the front.
  const front = frontOf(turn, count);
  useEffect(() => {
    const on = document.activeElement;
    if (!keysOn || !on?.classList.contains('ring-card') || !stage.current?.contains(on)) return;
    stage.current.querySelectorAll<HTMLElement>('.ring-card')[front]?.focus({ preventScroll: true });
  }, [front, keysOn]);

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMotion = () => query.matches && setPaused(true);
    const onTab = () => setHidden(document.hidden);
    query.addEventListener('change', onMotion);
    document.addEventListener('visibilitychange', onTab);
    const observer = new IntersectionObserver(
      ([entry]) => {
        const visible = (entry?.intersectionRatio ?? 0) >= 0.35;
        setInView(visible);
        if (visible) setLit(true);
      },
      { threshold: [0, 0.35] },
    );
    if (stage.current) observer.observe(stage.current);
    const running = timers.current;
    return () => {
      query.removeEventListener('change', onMotion);
      document.removeEventListener('visibilitychange', onTab);
      observer.disconnect();
      window.clearTimeout(running.rest);
      window.clearTimeout(running.hover);
    };
  }, []);

  function rest() {
    setResting(true);
    window.clearTimeout(timers.current.rest);
    timers.current.rest = window.setTimeout(() => setResting(false), REST_MS);
  }
  function setPointer(on: boolean) {
    setPointerOn(on);
    window.clearTimeout(timers.current.hover);
    if (on) timers.current.hover = window.setTimeout(() => setPointerOn(false), HOVER_MS);
  }
  function moveBy(steps: number) {
    rest();
    motion.current?.goTo(turn + steps, reducedMotion());
  }

  /** Width of one step under the finger: about the distance between two cards. */
  const stepWidth = () => Math.max(120, Math.min(420, (stage.current?.clientWidth ?? 0) * 0.45));

  function endDrag(e: PointerEvent) {
    const d = drag.current;
    drag.current = null;
    if (!d?.moving || d.id !== e.pointerId) return;
    // The browser sends the click of a drag at once. Any later one is meant.
    window.setTimeout(() => (dragged.current = false), 50);
    stage.current?.classList.remove('is-dragging');
    const speed = e.type === 'pointercancel' || e.timeStamp - d.lastTime > 80 ? 0 : d.speed;
    motion.current?.goTo(restAfterDrag(d.from, e.clientX - d.x, speed, stepWidth()), false);
    rest();
  }

  return {
    turn,
    front,
    turning,
    paused,
    /** The section has been seen: the lamp is lit and the cards stand on the ring. */
    lit,
    /** In view and not paused: the small lights move as well. */
    awake,
    togglePaused: () => {
      setPaused(!paused);
      setResting(false);
    },
    moveBy,
    moveTo: (index: number) => moveBy(stepsTo(index, turn, count)),
    /** For the click that the browser sends at the end of a drag. */
    wasDragged: () => dragged.current,
    stageProps: {
      ref: stage,
      // Whoever uses the keyboard must not lose the card. After a click the focus stays on it as well, but says nothing.
      onFocus: (e: FocusEvent) => setKeysOn(!byPointer.current && e.target.matches(':focus-visible')),
      onBlur: () => setKeysOn(false),
      onKeyUp: (e: KeyboardEvent) => {
        if (e.key === 'Escape') return;
        byPointer.current = false;
        setKeysOn(true);
      },
      onPointerLeave: () => setPointer(false),
      onPointerDown: (e: PointerEvent) => {
        byPointer.current = true;
        setKeysOn(false);
        if (count < 2 || !e.isPrimary || e.button !== 0) return;
        drag.current = { id: e.pointerId, x: e.clientX, from: 0, lastX: e.clientX, lastTime: e.timeStamp, speed: 0, moving: false };
      },
      onPointerMove: (e: PointerEvent) => {
        // Scrolling also brings cards under the pointer, without moving it.
        if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) setPointer(Boolean((e.target as Element).closest('.ring-card')));
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        const distance = e.clientX - d.x;
        if (!d.moving) {
          if (Math.abs(distance) < DRAG_FROM) return;
          d.moving = true;
          d.from = motion.current?.position ?? turn;
          dragged.current = true;
          stage.current?.setPointerCapture(e.pointerId);
          stage.current?.classList.add('is-dragging');
        }
        const time = Math.max(1, e.timeStamp - d.lastTime);
        d.speed = 0.6 * ((e.clientX - d.lastX) / time) + 0.4 * d.speed;
        d.lastX = e.clientX;
        d.lastTime = e.timeStamp;
        rest();
        motion.current?.hold(d.from - distance / stepWidth());
      },
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
    },
  };
}
