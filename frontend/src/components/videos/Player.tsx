import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import type { VideoSummary } from '@shared/types/video';
import { largePicture, smallPicture } from './pictures';
import { PlayerControls } from './PlayerControls';
import { useAbout } from './useAbout';
import { useYouTubePlayer } from './useYouTubePlayer';
import { plainPlayer } from './youtube';

interface Props {
  video: VideoSummary;
  next?: VideoSummary;
  onPlay: (video: VideoSummary) => void;
  /** false: the dialog is closed, or fades out. The player gets ready, or falls silent, and waits. */
  open: boolean;
  /** Starts again with a new player. */
  onRetry: () => void;
  dialog: RefObject<HTMLElement>;
}

/** The video with our control bar under it. In place of the player: what comes next, or why it does not play. */
export function Player({ video, next, onPlay, open, onRetry, dialog }: Props) {
  const { t } = useTranslation('videos');
  const about = useAbout();
  const box = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const { status, ready, player } = useYouTubePlayer(video.id, video.title, open, host);
  const [filled, setFilled] = useState(false);

  useEffect(() => {
    const onChange = () => setFilled(document.fullscreenElement === box.current && box.current !== null);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  useEffect(() => {
    if (open) return;
    setFilled(false);
    if (document.fullscreenElement) void document.exitFullscreen();
  }, [open]);

  /** Full screen. Browsers that can't (iPhone) fill their own window instead, by a class. */
  const fill = useCallback(() => {
    const el = box.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (document.fullscreenEnabled) el.requestFullscreen().catch(() => setFilled(true));
    else setFilled((f) => !f);
  }, []);

  const message = status === 'gone' ? t('player.gone') : status === 'failed' ? t('player.failed') : null;
  const over = status === 'ended' || message;
  // Until the picture moves, the video's own picture shows. The player alone would be black.
  const visible = ready && ['playing', 'paused', 'waiting'].includes(status);
  return (
    <div className={`player${filled ? ' is-filled' : ''}`} ref={box} data-status={status}>
      <div className="player-screen">
        {!over && <img key={video.id} loading="lazy" className="player-poster" style={{ backgroundImage: `url(${smallPicture(video.id)})` }} {...largePicture(video)} sizes="(max-width: 991px) 100vw, 1200px" alt="" />}
        <div className={`player-host${visible ? ' is-ready' : ''}`} ref={host} />
        {status === 'loading' && (
          <p className="player-wait" role="status">
            {t('player.loading')}
          </p>
        )}
        {open && status === 'plain' && (
          <iframe key={video.id} className="player-plain" src={plainPlayer(video.id)} title={video.title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
        )}
        {over && (
          <div className="player-end" role="status">
            {next && <img key={next.id} {...largePicture(next)} sizes="(max-width: 991px) 100vw, 1200px" alt="" />}
            <div>
              {message && <p className="player-message">{message}</p>}
              {next && (
                <>
                  <p className="player-after">{t('player.next')}</p>
                  <h3>{next.title}</h3>
                  <p className="player-about">{about(next)}</p>
                </>
              )}
              <div className="player-choice">
                {next && (
                  <button type="button" className="player-go" onClick={() => onPlay(next)}>
                    <i className="fas fa-play" aria-hidden="true" /> {t('player.play')}
                  </button>
                )}
                {status === 'ended' && (
                  <button type="button" onClick={() => player.current?.playVideo()}>
                    <i className="fas fa-redo" aria-hidden="true" /> {t('player.again')}
                  </button>
                )}
                {status === 'failed' && (
                  <button type="button" onClick={onRetry}>
                    <i className="fas fa-redo" aria-hidden="true" /> {t('player.retry')}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
      {status !== 'plain' && (
        <PlayerControls videoId={video.id} player={player} ready={ready} status={status} durationSec={video.durationSec} filled={filled} onFill={fill} keys={dialog} />
      )}
    </div>
  );
}
