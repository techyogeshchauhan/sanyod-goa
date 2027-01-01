import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, type CSSProperties, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { videosApi } from '@/api/videos';
import { SunriseLotus } from '@/components/ui/SunriseLotus';
import { CopyLink } from './CopyLink';
import { smallPicture, uprightPicture } from './pictures';
import { PlayerControls } from './PlayerControls';
import type { PlayerDialogProps } from './PlayerDialog';
import { ShortPicture } from './ShortsRail';
import { useVideoDialog } from './useVideoDialog';
import { useYouTubePlayer } from './useYouTubePlayer';
import { plainPlayer } from './youtube';

/** One Short at a time on the whole screen; the next one shows at its lower edge. */
export default function ShortsViewer({ video, playlist, from, onPlay, onClose }: PlayerDialogProps) {
  const { dialog, last } = useVideoDialog(video, from);
  // Before the first click the player gets ready with the first Short, without its pictures.
  const shown = last ?? playlist[0];
  return (
    <dialog
      ref={dialog}
      className="satsang-dialog shorts-viewer"
      tabIndex={-1}
      aria-labelledby="short-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      {shown && <Viewer {...{ playlist, onPlay, onClose, dialog }} video={shown} open={Boolean(video)} idle={!last} />}
    </dialog>
  );
}

/** Shorter movements are a tap; this far, or faster, they change the video. */
const TAP = 8;
const SWIPE = 56;
/** One push of a wheel or a touchpad sends many events, for up to a second. It changes the video once. */
const WHEEL_REST_MS = 650;
const WHEEL_GAP_MS = 150;
const WHEEL_LONG_MS = 1300;

type ViewerProps = Omit<PlayerDialogProps, 'from' | 'video'> & {
  video: NonNullable<PlayerDialogProps['video']>;
  open: boolean;
  /** Nothing has been opened yet. */
  idle: boolean;
  dialog: React.RefObject<HTMLDialogElement>;
};

function Viewer({ video, playlist, open, idle, onPlay, onClose, dialog }: ViewerProps) {
  const { t } = useTranslation('videos');
  const { t: tc } = useTranslation();
  const room = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const { status, ready, player } = useYouTubePlayer(video.id, video.title, open, host);
  // The home page knows only a few. All of them come in the same order: the Gita by its verses, then the other messages.
  const { data } = useQuery({ queryKey: ['videos', 'all'], queryFn: videosApi.all, enabled: !idle });
  const all = useMemo(() => [data?.shorts ?? [], playlist].find((list) => list.some((v) => v.id === video.id)) ?? [video, ...playlist], [data, playlist, video]);
  const at = all.findIndex((v) => v.id === video.id);
  const nth = (step: number) => all[(at + step + all.length) % all.length] ?? video;

  const go = useCallback(
    (step: 1 | -1) => {
      if (all.length > 1) onPlay(all[(at + step + all.length) % all.length]!);
    },
    [all, at, onPlay],
  );

  // A series goes on by itself.
  useEffect(() => {
    if (status === 'ended' && open) go(1);
    // Only when a video ends, not when the list arrives.
  }, [status]);

  const wheel = useRef({ step: -Infinity, last: -Infinity });
  useEffect(() => {
    const area = dialog.current;
    if (!area) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || !['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown'].includes(e.key)) return;
      if ((e.target as Element).matches('input')) return;
      e.preventDefault();
      go(/Down$/.test(e.key) ? 1 : -1);
    };
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || (e.target as Element).closest('.shorts-list')) return;
      const { step, last } = wheel.current;
      wheel.current.last = e.timeStamp;
      const since = e.timeStamp - step;
      if (Math.abs(e.deltaY) < 12 || since < WHEEL_REST_MS || (e.timeStamp - last < WHEEL_GAP_MS && since < WHEEL_LONG_MS)) return;
      wheel.current.step = e.timeStamp;
      go(e.deltaY > 0 ? 1 : -1);
    };
    area.addEventListener('keydown', onKey);
    area.addEventListener('wheel', onWheel, { passive: true });
    return () => {
      area.removeEventListener('keydown', onKey);
      area.removeEventListener('wheel', onWheel);
    };
  }, [dialog, go]);

  // Swiping works everywhere but on the playing video itself: touches there belong to YouTube, and nothing may cover it.
  const swipe = useRef<{ id: number; y: number; time: number; moving: boolean } | null>(null);
  const drag = (px: number) => room.current?.style.setProperty('--drag', `${px}px`);
  function endSwipe(e: PointerEvent) {
    const s = swipe.current;
    swipe.current = null;
    if (!s?.moving || s.id !== e.pointerId) return;
    room.current?.classList.remove('is-dragging');
    drag(0);
    const way = e.clientY - s.y;
    const fast = Math.abs(way) / Math.max(1, e.timeStamp - s.time) > 0.5;
    if (e.type !== 'pointercancel' && (Math.abs(way) > SWIPE || (fast && Math.abs(way) > 20))) go(way < 0 ? 1 : -1);
  }

  const message = status === 'gone' ? t('player.gone') : status === 'failed' ? t('player.failed') : null;
  const visible = ready && ['playing', 'paused', 'waiting'].includes(status);
  const reach = idle ? -1 : Math.min(2, Math.floor((all.length - 1) / 2));
  const around = Array.from({ length: Math.max(0, reach * 2 + 1) }, (_, i) => i - reach);
  const upcoming = all.length > 1 ? Array.from({ length: Math.min(all.length - 1, 24) }, (_, i) => nth(i + 1)) : [];

  return (
    <div
      className="shorts-room"
      ref={room}
      data-status={status}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0 || (e.target as Element).closest('button, input, .shorts-list')) return;
        swipe.current = { id: e.pointerId, y: e.clientY, time: e.timeStamp, moving: false };
      }}
      onPointerMove={(e) => {
        const s = swipe.current;
        if (!s || s.id !== e.pointerId) return;
        if (!s.moving) {
          if (Math.abs(e.clientY - s.y) < TAP) return;
          s.moving = true;
          room.current?.setPointerCapture(e.pointerId);
          room.current?.classList.add('is-dragging');
        }
        drag(e.clientY - s.y);
      }}
      onPointerUp={endSwipe}
      onPointerCancel={endSwipe}
    >
      <div className="player-air" aria-hidden="true">
        <img key={video.id} src={smallPicture(video.id)} alt="" loading="lazy" />
        <SunriseLotus className="player-lotus" />
      </div>
      <p className="player-room">{t('shorts.title')}</p>
      <button type="button" className="player-close" aria-label={tc('close')} onClick={onClose}>
        <i className="fas fa-times" aria-hidden="true" />
      </button>

      <div className="shorts-reel">
        {around.map((step) => {
          const v = nth(step);
          return <img key={v.id} className="shorts-picture" style={{ '--at': step } as CSSProperties} src={uprightPicture(v.id)} alt="" width={1080} height={1920} draggable={false} />;
        })}
        <div className={`player-host${visible ? ' is-ready' : ''}`} ref={host} />
        {open && status === 'plain' && <iframe key={video.id} className="player-plain" src={plainPlayer(video.id)} title={video.title} allow="autoplay; encrypted-media; picture-in-picture" />}
        {status === 'loading' && (
          <p className="player-wait" role="status">
            {t('player.loading')}
          </p>
        )}
        {message && (
          <div className="shorts-message" role="status">
            <p>{message}</p>
          </div>
        )}
      </div>

      <div className="shorts-steps">
        <button type="button" className="ring-button" aria-label={t('ring.previous')} disabled={all.length < 2} onClick={() => go(-1)}>
          <i className="fas fa-arrow-up" aria-hidden="true" />
        </button>
        <button type="button" className="ring-button" aria-label={t('ring.next')} disabled={all.length < 2} onClick={() => go(1)}>
          <i className="fas fa-arrow-down" aria-hidden="true" />
        </button>
      </div>

      <div className="shorts-text" key={video.id}>
        {video.subject && <p className="short-verse">{video.part && video.subject === 'gita' ? t('shorts.verse', { n: video.part }) : t(`subjects.${video.subject}`)}</p>}
        <h2 id="short-title">{video.title}</h2>
        <p className="player-text">{t(`about.${video.subject || 'other'}`)}</p>
      </div>

      <div className="shorts-bar">
        {status !== 'plain' && <PlayerControls videoId={video.id} player={player} ready={ready} status={status} durationSec={video.durationSec} keys={dialog} short />}
        <p className="player-source">
          {t('source')} <CopyLink id={video.id} />
        </p>
      </div>

      <div className="shorts-list">
        <h3>{t('player.next')}</h3>
        <ul>
          {upcoming.map((v) => (
            <li key={v.id}>
              <button type="button" aria-label={t('watch', { title: v.title })} onClick={() => onPlay(v)}>
                <ShortPicture video={v} />
                <span className="short-title">
                  {v.part && v.subject === 'gita' && <b>{t('shorts.verse', { n: v.part })}</b>}
                  {v.title}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
