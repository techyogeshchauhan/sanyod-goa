import { useTranslation } from 'react-i18next';
import type { VideoSummary } from '@shared/types/video';
import { clock } from '@/utils/format';
import { cardPicture } from './pictures';
import { useAbout } from './useAbout';

/** Long videos as plain cards; on a phone the picture stands beside its title. */
export function VideoGrid({ videos, onPlay }: { videos: VideoSummary[]; onPlay: (video: VideoSummary, card: HTMLElement) => void }) {
  const { t } = useTranslation('videos');
  const about = useAbout();
  return (
    <ul className="video-grid">
      {videos.map((v) => (
        <li key={v.id}>
          <button type="button" aria-label={t('watch', { title: v.title })} onClick={(e) => onPlay(v, e.currentTarget.querySelector<HTMLElement>('.video-picture')!)}>
            <span className="video-picture">
              <img {...cardPicture(v)} alt="" width={320} height={180} sizes="(max-width: 600px) 42vw, 300px" loading="lazy" decoding="async" />
              <i className="fas fa-play" aria-hidden="true" />
              {v.durationSec && <span className="video-time">{clock(v.durationSec)}</span>}
            </span>
            <span className="video-title">
              {v.title}
              <small>{about(v)}</small>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
