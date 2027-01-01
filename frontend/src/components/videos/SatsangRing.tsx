import { useRef, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import type { VideoSummary } from '@shared/types/video';
import { SunriseLotus } from '@/components/ui/SunriseLotus';
import { clock } from '@/utils/format';
import { largePicture, smallPicture } from './pictures';
import { stepsTo } from './ring';
import { useAbout } from './useAbout';
import { useRing } from './useRing';

/** Left edge (%), delay and duration (s) of the sparks that rise from the lamp. */
const SPARKS = [
  [12, 0, 11], [21, 6.5, 13], [29, 3, 9], [36, 9, 12], [43, 1.5, 10], [49, 5, 14],
  [55, 8, 9], [61, 2.5, 12], [68, 7, 11], [76, 4, 13], [84, 10, 10], [91, 1, 12],
] as const;
const vars = (values: Record<`--${string}`, string | number>) => values as CSSProperties;

interface Props {
  videos: VideoSummary[];
  busy: boolean;
  /** `card`: where the player grows out of. */
  onPlay: (video: VideoSummary, card: HTMLElement) => void;
}

/**
 * The videos walk around a lotus, as devotees walk around a shrine, and the one in front is lit. useRing and
 * RingMotion move them; the room itself is in styles/satsang.css.
 */
export function SatsangRing({ videos, busy, onPlay }: Props) {
  const { t } = useTranslation('videos');
  const about = useAbout();
  const count = videos.length;
  const ring = useRing(videos, busy);
  const { front } = ring;
  const video = videos[front]!;
  /** Cards that have been near the front keep their large picture. */
  const near = useRef(new Set<string>());

  return (
    <div
      className={`ring${ring.lit ? ' is-lit' : ''}${ring.awake ? ' is-live' : ''}`}
      role="group"
      aria-label={t('ring.label')}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') ring.moveBy(-1);
        if (e.key === 'ArrowRight') ring.moveBy(1);
      }}
    >
      <div className="ring-stage" {...ring.stageProps}>
        <div className="ring-glow" aria-hidden="true" />
        <div className="ring-scene">
          <div className="ring-floor" aria-hidden="true">
            <SunriseLotus className="ring-lotus" />
          </div>
          <div className="ring-lamp" aria-hidden="true" />
          {videos.map((v, i) => {
            const distance = Math.abs(stepsTo(i, ring.turn, count));
            if (ring.lit && distance <= 1) near.current.add(v.id);
            return (
              <button
                key={v.id}
                type="button"
                className={`ring-card${distance === 0 ? ' is-front' : ''}`}
                style={vars({ '--wait': Math.abs(stepsTo(i, 0, count)) })}
                // With the keyboard the arrow keys and the dots move the ring; only the front card needs a stop.
                tabIndex={distance === 0 ? 0 : -1}
                aria-label={t('watch', { title: v.title })}
                onClick={(e) => {
                  // `detail` is 0 for the Enter key, which is never part of a drag.
                  if (e.detail > 0 && ring.wasDragged()) return;
                  // One click plays any card. The ring brings it to the front meanwhile.
                  if (distance > 0) ring.moveTo(i);
                  onPlay(v, e.currentTarget);
                }}
              >
                <span className="ring-frame">
                  <img src={smallPicture(v.id)} alt="" width={320} height={180} loading="lazy" decoding="async" draggable={false} />
                  {near.current.has(v.id) && <LargePicture video={v} />}
                  <span className="ring-shade" />
                  <span className="ring-light" aria-hidden="true">
                    <span className="ring-play">
                      <i className="fas fa-play" />
                    </span>
                    {v.durationSec && <span className="video-time">{clock(v.durationSec)}</span>}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <div className="ring-sparks" aria-hidden="true">
          {SPARKS.map(([x, delay, time]) => (
            <span key={x} style={vars({ '--x': `${x}%`, '--delay': `${delay}s`, '--time': `${time}s` })} />
          ))}
        </div>
      </div>

      <div className="ring-caption" aria-live={ring.turning ? 'off' : 'polite'}>
        <div key={video.id}>
          <h3>{video.title}</h3>
          <p>{about(video)}</p>
        </div>
      </div>

      {count > 1 && (
        <div className="ring-controls">
          <button type="button" className="ring-button is-previous" aria-label={t('ring.previous')} onClick={() => ring.moveBy(-1)}>
            <i className="fas fa-arrow-left" aria-hidden="true" />
          </button>
          <div className="ring-dots">
            {videos.map((v, i) => (
              <button key={v.id} type="button" aria-label={t('ring.go', { n: i + 1, title: v.title })} aria-current={i === front || undefined} onClick={() => ring.moveTo(i)} />
            ))}
          </div>
          <button type="button" className="ring-button is-next" aria-label={t('ring.next')} onClick={() => ring.moveBy(1)}>
            <i className="fas fa-arrow-right" aria-hidden="true" />
          </button>
          <button type="button" className="ring-button is-pause" aria-label={t(ring.paused ? 'ring.play' : 'ring.pause')} onClick={ring.togglePaused}>
            <i className={ring.paused ? 'fas fa-play' : 'fas fa-pause'} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

/** Fades in over the small picture once it is there. On a phone with a fine screen 640 px are enough. */
function LargePicture({ video }: { video: VideoSummary }) {
  const [loaded, setLoaded] = useState(false);
  return <img {...largePicture(video)} sizes="(max-width: 720px) 48vw, 640px" alt="" decoding="async" draggable={false} className={`ring-large${loaded ? ' is-loaded' : ''}`} onLoad={() => setLoaded(true)} />;
}
