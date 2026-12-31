import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Seo } from '@/components/common/Seo';
import { CtaBand, PageHero, Section, type Tone } from '@/components/ui';
import { useBodyClass } from '@/hooks/useBodyClass';
import { LANG } from '@/i18n/lang';
import { withTexts } from '@/i18n/withTexts';
import '@/styles/pages/indian-knowledge.page.css';

const PATHS: { icon: string; deva: string; tone: Tone }[] = [
  { icon: 'fas fa-brain', deva: 'ज्ञान योग', tone: 'indigo' },
  { icon: 'fas fa-heart', deva: 'भक्ति योग', tone: 'rose' },
  { icon: 'fas fa-hands', deva: 'कर्म योग', tone: 'saffron' },
  { icon: 'fas fa-spa', deva: 'राज योग', tone: 'sage' },
];

const SCRIPTURES: { deva: string; tone: Tone }[] = [
  { deva: 'वेद', tone: 'saffron' },
  { deva: 'उपनिषद्', tone: 'indigo' },
  { deva: 'भगवद्गीता', tone: 'rose' },
  { deva: 'योगसूत्र', tone: 'sage' },
];

const MEDITATION: { icon: string; tone: Tone }[] = [
  { icon: 'fas fa-circle-notch', tone: 'indigo' },
  { icon: 'fas fa-om', tone: 'saffron' },
  { icon: 'fas fa-wind', tone: 'sky' },
];

const TEACHERS = [
  { deva: 'आदि शंकराचार्य', mono: 'शं' },
  { deva: 'स्वामी विवेकानन्द', mono: 'वि' },
];

const JUMP = [
  { id: 'wisdom', icon: 'fas fa-route' },
  { id: 'teachings', icon: 'fas fa-scroll' },
  { id: 'meditation', icon: 'fas fa-spa' },
  { id: 'teachers', icon: 'fas fa-user-graduate' },
  { id: 'quotes', icon: 'fas fa-quote-left' },
];

const tone = (t: Tone) => (t === 'saffron' ? '' : ` ${t}`);

/** The section currently under the sticky bars: the last one whose top has scrolled past them. */
function useActiveSection(ids: string[]) {
  const [active, setActive] = useState('');
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      // Header + section bar + a little slack (in-page jumps land at about 150px).
      const line = 180;
      let current = '';
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= line) current = id;
      }
      setActive(current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [ids]);
  return active;
}

const JUMP_IDS = JUMP.map((j) => j.id);

/** Indian Spiritual Knowledge (ind_know.php). */
export default function IndianKnowledgePage() {
  const { t } = useTranslation('spirituality');
  useBodyClass('page-indian-knowledge');
  const active = useActiveSection(JUMP_IDS);
  const trackRef = useRef<HTMLDivElement>(null);

  // Phones: keep the active chip in view inside the scrollable bar (scrolls the bar only, not the page).
  useEffect(() => {
    const track = trackRef.current;
    const chip = track?.querySelector<HTMLElement>('.ik-jump-link.active');
    if (!track || !chip || track.scrollWidth <= track.clientWidth) return;
    const left = chip.offsetLeft - (track.clientWidth - chip.offsetWidth) / 2;
    track.scrollTo({ left, behavior: 'smooth' });
  }, [active]);

  return (
    <>
      <Seo title={t('knowledge.title')} description={t('knowledge.lead')} />
      <PageHero
        center
        crumbs={[{ label: t('crumb') }, { label: t('knowledge.crumb') }]}
        deva="आत्मानं विद्धि"
        title={t('knowledge.title')}
        lead={t('knowledge.lead')}
        actions={
          <>
            <a href="#wisdom" className="btn btn-primary btn-lg">
              <i className="fas fa-book-open"></i> {t('knowledge.begin')}
            </a>
            <a href="#teachings" className="btn btn-light btn-lg">
              <i className="fas fa-scroll text-saffron"></i> {t('knowledge.scriptures.button')}
            </a>
          </>
        }
      >
        <p className="ik-hero-verse mt-4 mb-0">
          <span className="deva">“योगस्थः कुरु कर्माणि”</span>
          <span className="ik-hero-verse-en">{t('knowledge.verse')}</span>
        </p>
      </PageHero>

      {/* On-page navigation: stays under the header while the page scrolls. */}
      <nav className="ik-jump" aria-label={t('knowledge.onPage')}>
        <div className="container">
          <div className="ik-jump-track" ref={trackRef}>
            {withTexts(JUMP, t('knowledge.jump', { returnObjects: true })).map((j) => (
              <a key={j.id} href={`#${j.id}`} className={`ik-jump-link${active === j.id ? ' active' : ''}`} aria-current={active === j.id ? 'true' : undefined}>
                <i className={j.icon}></i>
                {j.label}
              </a>
            ))}
          </div>
        </div>
      </nav>

      <Section id="wisdom" deva="ज्ञानमार्गः" title={t('knowledge.paths.title')} lead={t('knowledge.paths.lead')}>
        <div className="row g-3 g-md-4">
          {withTexts(PATHS, t('knowledge.paths.items', { returnObjects: true })).map((p, i) => (
            <div className="col-6 col-lg-3" key={p.title}>
              <article className="ik-path card-soft hover reveal">
                <div className="ik-path-top">
                  <span className={`icon-badge mb-0${tone(p.tone)}`}>
                    <i className={p.icon}></i>
                  </span>
                  <span className="ik-path-num">0{i + 1}</span>
                </div>
                <h3 className="h4 mb-1">{p.title}</h3>
                {LANG === 'en' && <div className="ik-path-deva deva">{p.deva}</div>}
                <p className="text-muted mb-0">{p.text}</p>
              </article>
            </div>
          ))}
        </div>
      </Section>

      <Section id="teachings" tone="alt" deva="पवित्र ग्रन्थाः" title={t('knowledge.scriptures.title')} lead={t('knowledge.scriptures.lead')}>
        <div className="row g-3 g-md-4">
          {withTexts(SCRIPTURES, t('knowledge.scriptures.items', { returnObjects: true })).map((s) => (
            <div className="col-12 col-sm-6 col-lg-3" key={s.title}>
              <article className="ik-scripture card-soft hover reveal">
                <div className={`ik-cover${tone(s.tone)}`} aria-hidden="true">
                  {LANG === 'en' && <span className="ik-cover-tag">{s.tag}</span>}
                  <span className="ik-cover-deva deva">{s.deva}</span>
                  <span className="ik-cover-om deva">ॐ</span>
                </div>
                <div className="ik-scripture-body">
                  <h3 className="h4 mb-1">{s.title}</h3>
                  <div className="ik-facts">{s.facts}</div>
                  <p className="text-muted small">{s.text}</p>
                  <Link to="/spirituality/library" className="btn btn-outline-primary btn-sm mt-auto align-self-start">
                    {t('knowledge.scriptures.study')} <i className="fas fa-arrow-right"></i>
                  </Link>
                </div>
              </article>
            </div>
          ))}
        </div>
      </Section>

      <Section id="meditation" deva="ध्यान मार्गः" title={t('knowledge.meditation.title')} lead={t('knowledge.meditation.lead')}>
        <div className="row g-3 g-md-4 justify-content-center">
          {withTexts(MEDITATION, t('knowledge.meditation.items', { returnObjects: true })).map((m) => (
            <div className="col-md-4" key={m.title}>
              <article className="ik-practice card-soft hover reveal">
                <span className={`icon-badge${tone(m.tone)}`}>
                  <i className={m.icon}></i>
                </span>
                <div className="ik-practice-body">
                  <h3 className="h4">{m.title}</h3>
                  <p className="text-muted">{m.text}</p>
                  <Link to="/courses" className="ik-practice-cta">
                    {m.cta} <i className="fas fa-arrow-right"></i>
                  </Link>
                </div>
              </article>
            </div>
          ))}
        </div>
      </Section>

      <Section id="teachers" tone="alt" deva="आचार्याः" title={t('knowledge.teachers.title')} lead={t('knowledge.teachers.lead')}>
        <div className="row g-3 g-md-4">
          {withTexts(TEACHERS, t('knowledge.teachers.items', { returnObjects: true })).map((teacher) => (
            <div className="col-md-6" key={teacher.name}>
              <article className="ik-teacher card-soft reveal">
                <span className="ik-teacher-mono deva" aria-hidden="true">
                  {teacher.mono}
                </span>
                <div className="min-w-0">
                  <span className="chip indigo mb-2">{teacher.badge}</span>
                  <h3 className="h4 mb-0">{teacher.name}</h3>
                  {LANG === 'en' && <div className="ik-teacher-deva deva">{teacher.deva}</div>}
                  <p className="text-muted">{teacher.text}</p>
                  <div className="d-flex gap-2 flex-wrap">
                    {teacher.tags.map((tag) => (
                      <span className="chip muted" key={tag}>
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </article>
            </div>
          ))}
        </div>
      </Section>

      <Section id="quotes" deva="वचनामृतम्" title={t('knowledge.quotes.title')} lead={t('knowledge.quotes.lead')}>
        {/* Phones: a swipeable row; tablets and up: a 2 × 2 grid. */}
        <div className="ik-quotes" role="list">
          {t('knowledge.quotes.items', { returnObjects: true }).map((q) => (
            <figure className="card-soft quote-card ik-quote m-0" role="listitem" key={q.c}>
              <blockquote>“{q.q}”</blockquote>
              <cite>— {q.c}</cite>
            </figure>
          ))}
        </div>
        <p className="ik-swipe-hint d-md-none">
          <i className="fas fa-hand-point-right me-1"></i> {t('knowledge.quotes.swipe')}
        </p>
      </Section>

      <section className="section pt-0">
        <div className="container">
          <CtaBand
            deva="सर्वं ज्ञानं मयि विद्यते"
            title={t('knowledge.cta.title')}
            lead={t('knowledge.cta.lead')}
            actions={
              <>
                <Link to="/courses" className="btn btn-primary btn-lg">
                  <i className="fas fa-user-plus"></i> {t('knowledge.cta.enroll')}
                </Link>
                <Link to="/spirituality/personal-guidance" className="btn btn-outline-light btn-lg">
                  <i className="fas fa-comments"></i> {t('knowledge.cta.consult')}
                </Link>
              </>
            }
          />
        </div>
      </section>
    </>
  );
}
