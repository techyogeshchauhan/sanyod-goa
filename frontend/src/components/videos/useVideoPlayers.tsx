import { lazy, Suspense, useRef, useState, type ComponentType } from 'react';
import type { ChannelVideoKind, VideoSummary } from '@shared/types/video';
import type { PlayerDialogProps } from './PlayerDialog';
import { PlayerMissing } from './PlayerMissing';

const files = {
  video: () => import('./PlayerDialog'),
  short: () => import('./ShortsViewer'),
};
const PlayerDialog = lazy<ComponentType<PlayerDialogProps>>(() => files.video().catch(() => ({ default: PlayerMissing })));
const ShortsViewer = lazy<ComponentType<PlayerDialogProps>>(() => files.short().catch(() => ({ default: PlayerMissing })));

interface Open {
  /** The open one; null while both windows are closed. */
  video: VideoSummary | null;
  open: (video: VideoSummary) => void;
  close: () => void;
}

/**
 * The two windows of a page with videos: one for the long ones, one for the Shorts. `prepare` gets a player ready in
 * its closed window; a video itself loads with the click. The page has to draw `windows`.
 */
export function useVideoPlayers({ video, open, close }: Open, playlists: Record<ChannelVideoKind, VideoSummary[]>) {
  const [there, setThere] = useState({ video: false, short: false });
  const card = useRef<HTMLElement | null>(null);

  function play(v: VideoSummary, from: HTMLElement) {
    card.current = from;
    open(v);
  }
  const has = (kind: ChannelVideoKind) => there[kind] || video?.kind === kind;
  const add = (kind: ChannelVideoKind) => setThere((t) => (t[kind] ? t : { ...t, [kind]: true }));
  if (video && !there[video.kind]) add(video.kind);

  /** Without its file there is nothing to get ready. The click will try again and say so. */
  const prepare = (kind: ChannelVideoKind) => void files[kind]().then(() => add(kind), () => {});

  const props = (kind: ChannelVideoKind) => ({ video: video?.kind === kind ? video : null, playlist: playlists[kind], from: card, onPlay: open, onClose: close });
  const windows = (
    <>
      {/* One each, so that the second does not blank out the first while it loads. */}
      <Suspense fallback={null}>{has('video') && <PlayerDialog {...props('video')} />}</Suspense>
      <Suspense fallback={null}>{has('short') && <ShortsViewer {...props('short')} />}</Suspense>
    </>
  );
  return { play, prepare, windows };
}
