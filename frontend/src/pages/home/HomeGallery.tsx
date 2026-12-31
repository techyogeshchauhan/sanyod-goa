import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { GalleryPhoto } from '@shared/types/gallery';
import { api, unwrap } from '@/api/client';
import { LANG } from '@/i18n/lang';

export default function HomeGallery() {
  const { data } = useQuery({
    queryKey: ['gallery'],
    queryFn: () => unwrap<GalleryPhoto[]>(api.get('/gallery')),
    staleTime: 0,
  });
  return data?.length ? <Slideshow photos={data} /> : null;
}

function Slideshow({ photos }: { photos: GalleryPhoto[] }) {
  const { t } = useTranslation('home');
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [hover, setHover] = useState(false);
  const [inView, setInView] = useState(false);
  const frame = useRef<HTMLElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const count = photos.length;
  const current = index % count;
  const photo = photos[current]!;
  const caption = LANG === 'hi' ? photo.captionHi || photo.captionEn : photo.captionEn || photo.captionHi;
  const playing = count > 1 && !paused && !hover && inView;

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const stop = () => { if (motion.matches) setPaused(true); };
    motion.addEventListener('change', stop);
    const observer = new IntersectionObserver(([entry]) => setInView(Boolean(entry?.isIntersecting)));
    if (frame.current) observer.observe(frame.current);
    return () => {
      motion.removeEventListener('change', stop);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setIndex((n) => (n + 1) % count), 6000);
    return () => window.clearInterval(timer);
  }, [count, playing]);

  function step(offset: number) {
    setPaused(true);
    setIndex((current + count + offset) % count);
  }

  return (
    <section
      className="container home-gallery"
      aria-labelledby="gallery-heading"
      ref={frame}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') step(-1);
        if (e.key === 'ArrowRight') step(1);
      }}
    >
      <div className="home-heading">
        <h2 id="gallery-heading">{t('gallery.title')}</h2>
        {count > 1 && (
          <div className="gallery-controls">
            <button type="button" aria-label={t('gallery.previous')} onClick={() => step(-1)}>
              <i className="fas fa-arrow-left" aria-hidden="true" />
            </button>
            <span>{current + 1} / {count}</span>
            <button type="button" aria-label={t('gallery.next')} onClick={() => step(1)}>
              <i className="fas fa-arrow-right" aria-hidden="true" />
            </button>
            <button type="button" aria-label={paused ? t('gallery.play') : t('gallery.pause')} onClick={() => setPaused(!paused)}>
              <i className={paused ? 'fas fa-play' : 'fas fa-pause'} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
      <figure
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHover(true); }}
        onPointerLeave={() => setHover(false)}
        onTouchStart={({ touches }) => {
          const first = touches[0];
          touch.current = first && touches.length === 1 ? { x: first.clientX, y: first.clientY } : null;
        }}
        onTouchEnd={({ changedTouches }) => {
          const end = changedTouches[0];
          if (touch.current && end && count > 1) {
            const dx = end.clientX - touch.current.x;
            if (Math.abs(dx) > Math.max(45, Math.abs(end.clientY - touch.current.y))) step(dx < 0 ? 1 : -1);
          }
          touch.current = null;
        }}
      >
        <div className="gallery-stage">
          {photos.map((item, i) => (
            <div key={item.id} className="gallery-slide" aria-hidden={i !== current}>
              {Math.min(Math.abs(i - current), count - Math.abs(i - current)) <= 1 && (
                <>
                  <img className="gallery-backdrop" src={item.image} alt="" decoding="async" loading="lazy" />
                  <img className="gallery-photo" src={item.image} alt="" decoding="async" loading="lazy" />
                </>
              )}
            </div>
          ))}
        </div>
        <figcaption aria-live={playing ? 'off' : 'polite'} lang={caption === photo.captionHi ? 'hi' : 'en'}>{caption}</figcaption>
      </figure>
    </section>
  );
}
