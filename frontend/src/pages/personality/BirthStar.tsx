import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { birthStar, momentOf, type BirthStar as Star } from './moon';
import type { PersonalityTexts } from './texts';

const INDIA = 'Asia/Kolkata';
const FIRST_DATE = '1900-01-01';

/** Time zones by region: [Asia, [Asia/Dubai …]]. Old browsers that can't list them know at least their own. */
function zonesByRegion(): [string, string[]][] {
  const all = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [Intl.DateTimeFormat().resolvedOptions().timeZone];
  const regions = new Map<string, string[]>();
  for (const zone of all) {
    const [region, city] = zone.split('/');
    if (!city || zone === INDIA || zone === 'Asia/Calcutta') continue;
    regions.set(region!, [...(regions.get(region!) ?? []), zone]);
  }
  return [...regions];
}

/** Moon sign and Nakshatra from date and time of birth. Nothing is stored or sent. */
export function BirthStar({ texts }: { texts: PersonalityTexts['stars'] }) {
  const { t } = useTranslation('health');
  const [zones] = useState(zonesByRegion);
  const [star, setStar] = useState<Star | null>(null);
  const output = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!star) return;
    output.current!.focus({ preventScroll: true });
    output.current!.scrollIntoView({ block: 'nearest' });
  }, [star]);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const values = new FormData(e.currentTarget);
    setStar(birthStar(momentOf(String(values.get('date')), String(values.get('time')), String(values.get('zone')))));
  }

  return (
    <div className="container-narrow birth-star">
      <form className="card-flat" onSubmit={submit} onChange={() => setStar(null)}>
        <h2>{t('test.star.title')}</h2>
        <p>{t('test.star.text')}</p>
        <div className="row g-3">
          <div className="col-sm-6">
            <label className="form-label" htmlFor="birthDate">
              {t('test.star.date')}
            </label>
            <input className="form-control" type="date" id="birthDate" name="date" min={FIRST_DATE} max={new Date().toISOString().slice(0, 10)} required />
          </div>
          <div className="col-sm-6">
            <label className="form-label" htmlFor="birthTime">
              {t('test.star.time')}
            </label>
            <input className="form-control" type="time" id="birthTime" name="time" aria-describedby="birthTimeHint" required />
            <div className="form-text" id="birthTimeHint">
              {t('test.star.timeHint')}
            </div>
          </div>
          <div className="col-12">
            <label className="form-label" htmlFor="birthZone">
              {t('test.star.zone')}
            </label>
            <select className="form-select" id="birthZone" name="zone" defaultValue={INDIA} aria-describedby="birthZoneHint">
              <option value={INDIA}>{t('test.star.india')}</option>
              {zones.map(([region, list]) => (
                <optgroup key={region} label={region}>
                  {list.map((zone) => (
                    <option key={zone} value={zone}>
                      {zone.split('/').slice(1).reverse().join(', ').replace(/_/g, ' ')}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <div className="form-text" id="birthZoneHint">
              {t('test.star.zoneHint')}
            </div>
          </div>
          <div className="col-12">
            <button type="submit" className="btn btn-primary btn-lg">
              {t('test.star.submit')}
            </button>
          </div>
        </div>
      </form>
      <div ref={output} tabIndex={-1} className="star-output">
        {star && <StarResult star={star} texts={texts} />}
      </div>
      <p className="small text-muted text-center mt-4 mb-0">{t('test.star.facts')}</p>
    </div>
  );
}

function StarResult({ star, texts }: { star: Star; texts: PersonalityTexts['stars'] }) {
  const { t } = useTranslation('health');
  const neighbours = [star.near.rashi !== undefined && texts.rashis[star.near.rashi], star.near.nakshatra !== undefined && texts.nakshatras[star.near.nakshatra]].filter(Boolean);
  return (
    <section className="card-flat star-result">
      <Wheel star={star} rashis={texts.rashis} />
      <div>
        <dl>
          <div>
            <dt>{t('test.star.rashi')}</dt>
            <dd id="rashi">{texts.rashis[star.rashi]}</dd>
            <dd>{t('test.star.lord', { planet: texts.lords[star.rashiLord] })}</dd>
          </div>
          <div>
            <dt>{t('test.star.nakshatra')}</dt>
            <dd id="nakshatra">
              {texts.nakshatras[star.nakshatra]} <small>{t('test.star.pada', { n: star.pada })}</small>
            </dd>
            <dd>{t('test.star.lord', { planet: texts.lords[star.nakshatraLord] })}</dd>
          </div>
        </dl>
        {neighbours.length > 0 && (
          <p className="star-near" role="note">
            {t('test.star.near', { names: neighbours.join(t('test.star.and')) })}
          </p>
        )}
        <Link to="/spirituality/personal-guidance" className="btn btn-light btn-sm">
          {t('test.guidance')}
        </Link>
      </div>
    </section>
  );
}

/** The zodiac with the 12 signs outside and the 27 Nakshatras inside, and the Moon where it stood. */
function Wheel({ star, rashis }: { star: Star; rashis: string[] }) {
  // Mesha begins at the top and the signs run clockwise.
  const at = (longitude: number, r: number) => {
    const a = ((longitude - 90) * Math.PI) / 180;
    return [150 + r * Math.cos(a), 150 + r * Math.sin(a)].map((v) => v.toFixed(1)) as [string, string];
  };
  const line = (longitude: number, from: number, to: number) => `M${at(longitude, from).join(' ')}L${at(longitude, to).join(' ')}`;
  const sector = (from: number, to: number, inner: number, outer: number) =>
    `M${at(from, outer).join(' ')}A${outer} ${outer} 0 0 1 ${at(to, outer).join(' ')}L${at(to, inner).join(' ')}A${inner} ${inner} 0 0 0 ${at(from, inner).join(' ')}Z`;
  const [x, y] = at(star.longitude, 64);
  return (
    <svg className="star-wheel" viewBox="0 0 300 300" aria-hidden="true">
      <path className="here" d={sector(star.rashi * 30, star.rashi * 30 + 30, 80, 146)} />
      <path className="here" d={sector((star.nakshatra * 360) / 27, ((star.nakshatra + 1) * 360) / 27, 48, 80)} />
      <circle cx="150" cy="150" r="146" />
      <circle cx="150" cy="150" r="80" />
      <circle cx="150" cy="150" r="48" />
      <path d={rashis.map((_, i) => line(i * 30, 80, 146)).join('') + Array.from({ length: 27 }, (_, i) => line((i * 360) / 27, 48, 80)).join('')} />
      {rashis.map((name, i) => {
        const [tx, ty] = at(i * 30 + 15, 115);
        return (
          <text key={name} x={tx} y={ty} className={i === star.rashi ? 'here' : ''}>
            {name.split(' (')[0]}
          </text>
        );
      })}
      <circle className="moon" cx={x} cy={y} r="9" />
    </svg>
  );
}
