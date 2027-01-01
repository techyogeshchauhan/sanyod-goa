import { useEffect, useRef, useState, type RefObject } from 'react';
import { LANG } from '@/i18n/lang';
import { loadYouTube, PLAYER_HOST, type YouTubePlayer } from './youtube';

/**
 * loading: until the picture moves. waiting: ready, but the browser wants a tap first. gone: deleted, private or
 * not allowed on other websites. failed: it does not play for another reason. plain: YouTube's script is blocked.
 */
export type PlayerStatus = 'loading' | 'waiting' | 'playing' | 'paused' | 'ended' | 'gone' | 'failed' | 'plain';

const STATE = { ended: 0, playing: 1, paused: 2, buffering: 3 } as const;
const GONE = [100, 101, 150];
/** After this long without moving pictures the play button is offered. */
const AUTOPLAY_MS = 3000;
const FRAME_MS = 12_000;
/** The window has faded out by then. */
const STOP_MS = 300;

/**
 * One YouTube player inside `host`, for as long as the component is there. While it is not `open` it only waits:
 * YouTube sends nothing of a video before it is asked to play, but its player is large, and this way it is there at the
 * first click. Another `id` plays in the same player.
 */
export function useYouTubePlayer(id: string, title: string, open: boolean, host: RefObject<HTMLElement>) {
  const player = useRef<YouTubePlayer | null>(null);
  const [ready, setReady] = useState(false);
  const [slow, setSlow] = useState(false);
  const [status, setStatus] = useState<PlayerStatus>('loading');
  const [round, setRound] = useState(0);
  const now = useRef({ id, open });
  now.current = { id, open };
  /** The video that the player was told to play. */
  const asked = useRef<string | null>(null);
  /** There is no player, or a broken one. The next opening makes another. */
  const missed = useRef(false);

  useEffect(() => {
    const place = host.current;
    if (!place) return;
    let over = false;
    let created: YouTubePlayer | null = null;
    const patience = window.setTimeout(() => (missed.current = !player.current), FRAME_MS);
    loadYouTube()
      .then(({ Player }) => {
        if (over) return;
        if (now.current.open) asked.current = now.current.id;
        // YouTube replaces this element with its frame, so React must not know it.
        const mount = place.appendChild(document.createElement('div'));
        created = new Player(mount, {
          host: PLAYER_HOST,
          videoId: now.current.id,
          playerVars: { autoplay: now.current.open ? 1 : 0, controls: 0, rel: 0, playsinline: 1, iv_load_policy: 3, hl: LANG, origin: window.location.origin },
          events: {
            onReady: () => {
              if (over) return;
              player.current = created;
              missed.current = false;
              setReady(true);
            },
            onStateChange: ({ data }) => {
              const { open } = now.current;
              // Nothing may play behind a closed window.
              if (data === STATE.playing && !open) created?.stopVideo();
              else if (data === STATE.playing) setStatus('playing');
              // While the next video loads, YouTube still reports that the last one stopped.
              if (data === STATE.paused) setStatus((s) => (s === 'loading' || (!open && s !== 'playing') ? s : 'paused'));
              if (data === STATE.ended && open) setStatus('ended');
            },
            onError: ({ data }) => now.current.open && setStatus(GONE.includes(data) ? 'gone' : 'failed'),
            onAutoplayBlocked: () => now.current.open && setStatus('waiting'),
          },
        });
      })
      .catch(() => {
        if (over) return;
        if (now.current.open) setStatus('plain');
        else missed.current = true;
      });
    return () => {
      over = true;
      window.clearTimeout(patience);
      setReady(false);
      player.current = null;
      asked.current = null;
      created?.destroy();
      place.replaceChildren();
    };
  }, [host, round]);

  useEffect(() => {
    if (open && missed.current) {
      missed.current = false;
      setStatus('loading');
      setRound((n) => n + 1);
    } else if (!open && (status === 'plain' || status === 'failed')) missed.current = true;
  }, [open, status]);

  useEffect(() => {
    const p = player.current;
    if (!ready || !p) return;
    if (open) {
      p.getIframe().title = title;
      if (asked.current === id) return;
      asked.current = id;
      setStatus('loading');
      p.loadVideoById(id);
    } else if (asked.current) {
      asked.current = null;
      p.pauseVideo();
      const timer = window.setTimeout(() => p.stopVideo(), STOP_MS);
      return () => window.clearTimeout(timer);
    }
  }, [ready, open, id, title]);

  // The frame itself may be blocked as well. If it is only slow, `ready` puts this right.
  useEffect(() => {
    if (!open || ready) return;
    const timer = window.setTimeout(() => setSlow(true), FRAME_MS);
    return () => {
      window.clearTimeout(timer);
      setSlow(false);
    };
  }, [open, ready, round]);

  useEffect(() => {
    if (!ready || !open || status !== 'loading') return;
    // A video that is on its way needs no tap, only time.
    const timer = window.setInterval(() => player.current?.getPlayerState() !== STATE.buffering && setStatus((s) => (s === 'loading' ? 'waiting' : s)), AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [ready, open, status, id]);

  let seen = status;
  if (open && status !== 'plain') {
    if (!ready) seen = slow ? 'failed' : 'loading';
    // Until the effect above has asked for this video, the state is still that of the last one.
    else if (asked.current !== id) seen = 'loading';
  }
  return { status: seen, ready, player };
}
