import { useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { VideoSummary } from '@shared/types/video';

/**
 * The open video is a step in the browser's history, so the Back button closes the player and the visitor
 * stays on the page. After a reload nothing opens by itself.
 */
export function useOpenVideo() {
  const navigate = useNavigate();
  const { pathname, search, hash, state } = useLocation();
  /** Videos opened since the page was loaded. The history remembers only which one is open. */
  const opened = useRef(new Map<string, VideoSummary>());
  const video = opened.current.get((state as { video?: string } | null)?.video ?? '') ?? null;
  return {
    video,
    open: (v: VideoSummary) => {
      opened.current.set(v.id, v);
      // The next video takes the place of the last one: a single Back still closes the player.
      navigate({ pathname, search, hash }, { state: { ...(state as object | null), video: v.id }, replace: Boolean(video), preventScrollReset: true });
    },
    close: () => navigate(-1),
  };
}
