import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useMatch, useNavigate } from 'react-router-dom';
import type { VideoSubject, VideoSummary } from '@shared/types/video';
import { videosApi } from '@/api/videos';
import { PageError } from '@/components/common/PageState';
import { Seo } from '@/components/common/Seo';
import { SatsangRing } from '@/components/videos/SatsangRing';
import { ShortsRail } from '@/components/videos/ShortsRail';
import { useNear } from '@/components/videos/useNear';
import { useVideoPlayers } from '@/components/videos/useVideoPlayers';
import { VideoGrid } from '@/components/videos/VideoGrid';
import '@/styles/satsang.css';

/** In this order, if there are videos of them. */
const SUBJECTS: VideoSubject[] = ['sankhya', 'meditation', 'life', 'yogis', 'india', 'gurukul', 'gita'];
/** With fewer there is nothing to turn. */
const RING_MIN = 3;
const SHOWN = 12;
const NONE: VideoSummary[] = [];

/** Classes and chapters in their order, then the newest. The API sends the newest first. */
const inSeries = (a: VideoSummary, b: VideoSummary) => (a.part ?? Infinity) - (b.part ?? Infinity) || 0;

/** All of Maharaj Ji's videos. /videos/<id> is the same page with that video open. */
export default function VideosPage() {
  const { t } = useTranslation('videos');
  const { data, error } = useQuery({ queryKey: ['videos', 'all'], queryFn: videosApi.all });
  const { data: home } = useQuery({ queryKey: ['videos', 'home'], queryFn: videosApi.home });
  const [subject, setSubject] = useState<VideoSubject | ''>('');
  const [shown, setShown] = useState(SHOWN);
  const top = useRef<HTMLElement>(null);

  const videos = data?.videos ?? NONE;
  const ring = home?.ring ?? NONE;
  const list = useMemo(() => (subject ? videos.filter((v) => v.subject === subject).sort(inSeries) : videos), [videos, subject]);
  const [gita, messages] = useMemo(() => [true, false].map((verses) => (data?.shorts ?? NONE).filter((v) => (v.subject === 'gita') === verses)) as [VideoSummary[], VideoSummary[]], [data]);

  // The open video is the address of the page. Closing goes back to where the visitor was, or to the library when the
  // visitor came by a link to the video.
  const navigate = useNavigate();
  const { state } = useLocation();
  const id = useMatch('/videos/:id')?.params.id;
  const video = useMemo(() => (data && id ? ([...data.videos, ...data.shorts].find((v) => v.id === id) ?? null) : null), [data, id]);
  /** "Previous" and "next" follow the part of the page in which the visitor opened the video. */
  const [playlist, setPlaylist] = useState<VideoSummary[]>(NONE);
  const { play, prepare, windows } = useVideoPlayers(
    {
      video,
      open: (v) => navigate(`/videos/${v.id}`, { replace: Boolean(id), state: id ? state : { opened: true }, preventScrollReset: true }),
      close: () => ((state as { opened?: boolean } | null)?.opened ? navigate(-1) : navigate('/videos', { replace: true, preventScrollReset: true })),
    },
    { video: playlist.some((v) => v.id === video?.id) ? playlist : videos, short: data?.shorts ?? NONE },
  );
  const playFrom = (from: VideoSummary[]) => (v: VideoSummary, card: HTMLElement) => {
    setPlaylist(from);
    play(v, card);
  };

  const near = useNear(top, '50%', false);
  const hasVideos = videos.length > 0;
  useEffect(() => {
    if (near && hasVideos) prepare('video');
  }, [near, hasVideos]);

  const missing = data && id && !video;
  const empty = data && !videos.length && !data.shorts.length;
  const hasRing = ring.length >= RING_MIN;
  return (
    <>
      <Seo title={video?.title ?? t('title')} description={video ? `${video.title}. ${t(`about.${video.subject || 'other'}`)}` : t('library.description')} />
      <section className="satsang is-opening" aria-labelledby="satsang-title" ref={top}>
        <div className="container satsang-head">
          <h1 id="satsang-title">{t('title')}</h1>
          <p>{t('lead')}</p>
          {missing && (
            <p className="satsang-note" role="status">
              {t('library.missing')}
            </p>
          )}
          {empty && <p className="satsang-note">{t('library.empty')}</p>}
        </div>
        {error && !data && <PageError error={error} />}
        {hasRing && (
          <>
            <h2 className="visually-hidden">{t('ring.label')}</h2>
            <SatsangRing videos={ring} busy={Boolean(video)} onPlay={playFrom(ring)} />
          </>
        )}
        {!home && !error && <div className="ring-space" />}
      </section>

      <section className="satsang is-library">
        {hasVideos && (
          <div className="container">
            <h2 id="library-title">{t('library.title')}</h2>
            <div className="library-filter" role="group" aria-label={t('library.filter')}>
              {['' as const, ...SUBJECTS.filter((s) => videos.some((v) => v.subject === s))].map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={subject === s}
                  onClick={() => {
                    setSubject(s);
                    setShown(SHOWN);
                  }}
                >
                  {s ? t(`subjects.${s}`) : t('library.all')}
                </button>
              ))}
            </div>
            <VideoGrid videos={list.slice(0, shown)} onPlay={playFrom(list)} />
            {list.length > shown && (
              <button type="button" className="satsang-all" onClick={() => setShown(list.length)}>
                {t('library.more', { count: list.length - shown })}
              </button>
            )}
          </div>
        )}
        {gita.length > 0 && <ShortsRail title={t('subjects.gita')} heading="h2" shorts={gita} onPlay={play} onSeen={() => prepare('short')} />}
        {messages.length > 0 && <ShortsRail title={t('shorts.others')} heading="h2" shorts={messages} onPlay={play} onSeen={() => prepare('short')} />}
        {data && !empty && <p className="satsang-source">{t('source')}</p>}
      </section>
      {windows}
    </>
  );
}
