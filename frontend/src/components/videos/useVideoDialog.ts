import { useEffect, useRef, useState, type RefObject } from 'react';
import type { VideoSummary } from '@shared/types/video';

/**
 * Opens a <dialog> out of the clicked card while there is a `video`, and fades it out when there is none.
 * `last` is the video to draw: it stays when the dialog closes, and is null before the first one.
 */
export function useVideoDialog(video: VideoSummary | null, from: RefObject<HTMLElement>) {
  const dialog = useRef<HTMLDialogElement>(null);
  const fading = useRef<Animation | null>(null);
  const [last, setLast] = useState(video);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (video) {
      fading.current?.cancel();
      el.classList.remove('is-closing');
      setLast(video);
      if (!el.open) {
        const page = document.documentElement;
        page.style.setProperty('--scroll-bar', `${window.innerWidth - page.clientWidth}px`);
        el.showModal();
        if (!still && from.current) growOutOf(from.current, el);
      }
      // Not the close button, which the space bar would press; and the entry of the list that was clicked is gone.
      el.focus();
      return;
    }
    if (!el.open) return;
    const close = () => el.close();
    if (still) return close();
    el.classList.add('is-closing');
    const fade = el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(12px) scale(0.975)' }], { duration: 240, easing: 'ease-in' });
    fade.onfinish = close;
    fading.current = fade;
  }, [video, from]);

  // A click on the video puts the keyboard into YouTube's frame, where our keys do not work.
  useEffect(() => {
    const el = dialog.current;
    if (!video || !el) return;
    let tabbed = -Infinity;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab') tabbed = e.timeStamp;
    };
    // Who walks into the frame with the Tab key may walk through it.
    const onBlur = (e: FocusEvent) => e.timeStamp - tabbed > 500 && window.setTimeout(() => document.activeElement?.tagName === 'IFRAME' && el.focus());
    el.addEventListener('keydown', onKey);
    window.addEventListener('blur', onBlur);
    return () => {
      el.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', onBlur);
    };
  }, [video]);

  return { dialog, last: video ?? last };
}

function growOutOf(card: HTMLElement, dialog: HTMLElement) {
  const [a, b] = [card.getBoundingClientRect(), dialog.getBoundingClientRect()];
  if (!a.width || !b.width) return;
  const x = a.left + a.width / 2 - b.left - b.width / 2;
  const y = a.top + a.height / 2 - b.top - b.height / 2;
  dialog.animate([{ opacity: 0, transform: `translate(${x}px, ${y}px) scale(${a.width / b.width})` }, { opacity: 1, offset: 0.45 }, { transform: 'none' }], {
    duration: 480,
    easing: 'cubic-bezier(0.22, 0.75, 0.25, 1)',
  });
}
