import { Helmet } from 'react-helmet-async';
import { useTranslation } from 'react-i18next';
import { SITE } from '@/config/site';

/** Title and description of a page for the browser tab and search engines. PublicLayout sets the defaults. */
export function Seo({ title, description }: { title?: string; description?: string }) {
  const { t } = useTranslation();
  return (
    <Helmet>
      <title>{title ? `${title} | ${SITE.name}` : t('siteTitle')}</title>
      <meta name="description" content={description || t('siteDescription')} />
    </Helmet>
  );
}
