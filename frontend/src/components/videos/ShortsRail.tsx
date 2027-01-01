import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { VideoSummary } from '@shared/types/video';
import { clock } from '@/utils/format';
import { uprightPicture } from './pictures';
import { useNear } from './useNear';

interface Props {
  title: string;
  heading?: 'h2' | 'h3';
  shorts: VideoSummary[];
  onPlay: (video: VideoSummary, card: HTMLElement) => void;
  /** The visitor sees the row: time to get its player ready. */
  onSeen: () => void;
}

/** A row of upright cards, in niches like those for the lamps of a temple. It scrolls sideways. */
export function ShortsRail({ title, heading: Heading = 'h3', shorts, onPlay, onSeen }: Props) {
  const { t } = useTranslation('videos');
  const id = useId();
  const rail = useRef<HTMLUListElement>(null);
  const seen = useNear(rail, '0%');
  useEffect(() => {
    if (seen) onSeen();
  }, [seen]);
  const [end, setEnd] = useState<'start' | 'end' | ''>('start');

  function onScroll() {
    const el = rail.current;
    if (el) setEnd(el.scrollLeft < 8 ? 'start' : el.scrollLeft + el.clientWidth > el.scrollWidth - 8 ? 'end' : '');
  }
  const scroll = (to: 1 | -1) => rail.current?.scrollBy({ left: to * rail.current.clientWidth * 0.8, behavior: 'smooth' });

  return (
    <div className="shorts" role="group" aria-labelledby={id}>
      <div className="container shorts-head">
        <Heading id={id}>{title}</Heading>
        <div>
          <button type="button" className="ring-button" aria-label={t('shorts.back')} disabled={end === 'start'} onClick={() => scroll(-1)}>
            <i className="fas fa-arrow-left" aria-hidden="true" />
          </button>
          <button type="button" className="ring-button" aria-label={t('shorts.more')} disabled={end === 'end'} onClick={() => scroll(1)}>
            <i className="fas fa-arrow-right" aria-hidden="true" />
          </button>
        </div>
      </div>
      <ul className="shorts-rail" ref={rail} onScroll={onScroll}>
        {shorts.map((v) => (
          <li key={v.id}>
            <button type="button" aria-label={t('watch', { title: v.title })} onClick={(e) => onPlay(v, e.currentTarget.querySelector<HTMLElement>('.short-niche')!)}>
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
  );
}

export function ShortPicture({ video }: { video: VideoSummary }) {
  return (
    <span className="short-niche">
      <img src={uprightPicture(video.id)} alt="" width={1080} height={1920} loading="lazy" decoding="async" draggable={false} />
      <i className="fas fa-play" aria-hidden="true" />
      {video.durationSec && <span className="video-time">{clock(video.durationSec)}</span>}
    </span>
  );
}
