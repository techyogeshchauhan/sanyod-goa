import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { videosApi } from '@/api/videos';
import { SatsangRing } from '@/components/videos/SatsangRing';
import { ShortsRail } from '@/components/videos/ShortsRail';
import { useNear } from '@/components/videos/useNear';
import { useOpenVideo } from '@/components/videos/useOpenVideo';
import { useVideoPlayers } from '@/components/videos/useVideoPlayers';
import { VideoGrid } from '@/components/videos/VideoGrid';
import '@/styles/satsang.css';

/** With fewer there is nothing to turn. */
const RING_MIN = 3;

/** Maharaj Ji's videos: the evening lamp of the home page, after the sunrise at its top. */
export default function HomeSatsang() {
  const { t } = useTranslation('videos');
  const { data, isError } = useQuery({ queryKey: ['videos', 'home'], queryFn: videosApi.home });
  const openVideo = useOpenVideo();
  const { play, prepare, windows } = useVideoPlayers(openVideo, { video: data?.ring ?? [], short: data?.shorts ?? [] });
  const section = useRef<HTMLElement>(null);
  const near = useNear(section, '50%');
  const count = data?.ring.length ?? 0;
  useEffect(() => {
    if (near && count) prepare('video');
  }, [near, count]);
  if (isError || data?.ring.length === 0) return null;

  return (
    <section className="satsang" aria-labelledby="satsang-title" ref={section}>
      <div className="container satsang-head">
        <h2 id="satsang-title">{t('title')}</h2>
        <p>{t('lead')}</p>
      </div>
      {!data && <div className="ring-space" />}
      {data && count >= RING_MIN && <SatsangRing videos={data.ring} busy={Boolean(openVideo.video)} onPlay={play} />}
      {data && count < RING_MIN && (
        <div className="container">
          <VideoGrid videos={data.ring} onPlay={play} />
        </div>
      )}
      {data && data.shorts.length > 0 && <ShortsRail title={t('shorts.title')} shorts={data.shorts} onPlay={play} onSeen={() => prepare('short')} />}
      {data && (
        <Link className="satsang-all" to="/videos">
          {t('library.link')}
        </Link>
      )}
      <p className="satsang-source">{t('source')}</p>
      {windows}
    </section>
  );
}
