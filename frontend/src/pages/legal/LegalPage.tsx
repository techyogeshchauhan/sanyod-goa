import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router-dom';
import { RichText } from '@/components/common/RichText';
import { Seo } from '@/components/common/Seo';
import { PageHero } from '@/components/ui';
import { BUSINESS, type BusinessKey } from '@/config/business';
import { LANG } from '@/i18n/lang';
import { longDate } from '@/utils/format';

export const LEGAL_DOCS = ['terms', 'privacy', 'refunds'] as const;
export type LegalDoc = (typeof LEGAL_DOCS)[number];

function detail(key: BusinessKey): string {
  const entry = BUSINESS[key];
  const value = typeof entry === 'string' ? entry : entry[LANG];
  return key === 'effectiveDate' && value ? longDate(value) : value;
}

/** Terms, privacy policy or refund policy. The texts are in ./texts, the details of the business in config/business. */
export function LegalPage({ doc, text }: { doc: LegalDoc; text: string }) {
  const { t } = useTranslation('about');
  const isDraft = (Object.keys(BUSINESS) as BusinessKey[]).some((key) => !detail(key));
  const filled = text.replace(/\{\{(\w+)\}\}/g, (_all, key: BusinessKey) => {
    const value = detail(key);
    if (!value) return `**[${t(`legal.missing.${key}`)}]**`;
    return key === 'email' ? `[${value}](mailto:${value})` : value;
  });
  return (
    <>
      <Seo title={t(`legal.${doc}.title`)} description={t(`legal.${doc}.lead`)} />
      <PageHero compact crumbs={[{ label: t(`legal.${doc}.title`) }]} title={t(`legal.${doc}.title`)} lead={t(`legal.${doc}.lead`)} />
      <section className="section">
        <div className="container legal-text">
          <nav className="d-flex flex-wrap gap-2 mb-4" aria-label={t('legal.nav')}>
            {LEGAL_DOCS.map((other) => (
              <NavLink key={other} to={`/${other}`} className={({ isActive }) => `btn btn-sm ${isActive ? 'btn-primary' : 'btn-outline-primary'}`}>
                {t(`legal.${other}.title`)}
              </NavLink>
            ))}
          </nav>
          {isDraft && <div className="alert alert-warning">{t('legal.draft')}</div>}
          <div className={`prose${LANG === 'hi' ? ' deva-text' : ''}`}>
            <RichText text={filled} />
          </div>
        </div>
      </section>
    </>
  );
}
