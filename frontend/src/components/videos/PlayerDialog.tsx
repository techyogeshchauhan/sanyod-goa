import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import type { VideoSummary } from '@shared/types/video';
import { videosApi } from '@/api/videos';
import { SunriseLotus } from '@/components/ui/SunriseLotus';
import { LANG } from '@/i18n/lang';
import { clock } from '@/utils/format';
import { CopyLink } from './CopyLink';
import { smallPicture } from './pictures';
import { Player } from './Player';
import { useAbout } from './useAbout';
import { useVideoDialog } from './useVideoDialog';

export interface PlayerDialogProps {
  /** null closes it. */
  video: VideoSummary | null;
  /** The order that "previous" and "next" follow. The player gets ready with the first of them. */
  playlist: VideoSummary[];
  /** The dialog opens out of this card. */
  from: RefObject<HTMLElement>;
  onPlay: (video: VideoSummary) => void;
  onClose: () => void;
}

/**
 * A video on top of the page. It fills its left side with the picture and our controls; the title, a few words about
 * it, previous and next, and the suggestions stand beside it, or below it on an upright screen.
 */
export default function PlayerDialog({ video, playlist, from, onPlay, onClose }: PlayerDialogProps) {
  const { t } = useTranslation('videos');
  const { t: tc } = useTranslation();
  const about = useAbout();
  const layout = useRef<HTMLDivElement>(null);
  const side = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const { dialog, last } = useVideoDialog(video, from);
  // Before the first click the player gets ready with the first video of the ring.
  const shown = last ?? playlist[0];
  /** What was watched before, for the way back. */
  const [trail, setTrail] = useState<VideoSummary[]>([]);
  const [attempt, setAttempt] = useState(0);
  const { data, isPlaceholderData } = useQuery({
    queryKey: ['videos', shown?.id],
    queryFn: () => videosApi.get(shown!.id),
    enabled: Boolean(video),
    placeholderData: keepPreviousData,
  });

  useEffect(() => {
    // Which of them scrolls depends on the shape of the screen.
    for (const part of [layout, side, list]) part.current?.scrollTo(0, 0);
    if (!video) setTrail([]);
  }, [video]);

  const at = playlist.findIndex((v) => v.id === shown?.id);
  const neighbour = (step: number) => (at < 0 || playlist.length < 2 ? undefined : playlist[(at + step + playlist.length) % playlist.length]);
  const related = (data?.next ?? []).filter((v) => v.id !== shown?.id);
  const next = neighbour(1) ?? related[0];
  const previous = trail[trail.length - 1] ?? neighbour(-1);
  const suggestions = next ? [next, ...related.filter((v) => v.id !== next.id)] : [];

  function play(v: VideoSummary) {
    setTrail([...trail, shown!]);
    onPlay(v);
  }
  function back(v: VideoSummary) {
    setTrail(trail.slice(0, -1));
    onPlay(v);
  }

  return (
    <dialog
      ref={dialog}
      className="satsang-dialog"
      tabIndex={-1}
      aria-labelledby="player-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === dialog.current && onClose()}
    >
      {shown && (
        <div className="player-layout" ref={layout}>
          <div className="player-air" aria-hidden="true">
            <img key={shown.id} src={smallPicture(shown.id)} alt="" loading="lazy" />
            <SunriseLotus className="player-lotus" />
          </div>
          <div className="player-top">
            <p className="player-room">{t('title')}</p>
            <button type="button" className="player-close" aria-label={tc('close')} onClick={onClose}>
              <i className="fas fa-times" aria-hidden="true" />
            </button>
            <Player key={attempt} video={shown} next={next} onPlay={play} open={Boolean(video)} onRetry={() => setAttempt((n) => n + 1)} dialog={dialog} />
          </div>
          <div className="player-side" ref={side}>
            <div className="player-info" key={shown.id}>
              <h2 id="player-title">{shown.title}</h2>
              <div className="player-line">
                <p className="player-about">{about(shown)}</p>
                <CopyLink id={shown.id} />
              </div>
              {/* The descriptions on YouTube are in Hindi, and most videos have none. */}
              <p className="player-text">{!isPlaceholderData && ((LANG === 'hi' && data?.description) || t(`about.${shown.subject || 'other'}`))}</p>
            </div>
            <div className="player-steps">
              <button type="button" disabled={!previous} aria-label={previous && `${t('ring.previous')}: ${previous.title}`} onClick={() => previous && back(previous)}>
                <i className="fas fa-arrow-left" aria-hidden="true" /> {t('player.previous')}
              </button>
              <button type="button" disabled={!next} aria-label={next && `${t('ring.next')}: ${next.title}`} onClick={() => next && play(next)}>
                {t('player.following')} <i className="fas fa-arrow-right" aria-hidden="true" />
              </button>
            </div>
            <div className="player-list" ref={list}>
              {suggestions.length > 0 && <h3>{t('player.next')}</h3>}
              <ul>
                {suggestions.map((v) => (
                  <li key={v.id}>
                    <button type="button" onClick={() => play(v)}>
                      <span className="player-thumb">
                        <img src={smallPicture(v.id)} alt="" width={320} height={180} loading="lazy" />
                        {v.durationSec && <span className="video-time">{clock(v.durationSec)}</span>}
                      </span>
                      <span>
                        {v.title}
                        {v.subject && <small>{t(`subjects.${v.subject}`)}</small>}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="player-source">{t('source')}</p>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
