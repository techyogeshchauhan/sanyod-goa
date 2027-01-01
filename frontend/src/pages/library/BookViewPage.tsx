import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { libraryApi } from '@/api/catalog';
import { ApiError } from '@/api/client';
import { PageError } from '@/components/common/PageState';
import { Seo } from '@/components/common/Seo';
import { FitImage, Spinner } from '@/components/ui';
import { fileSize, longDate, nl2lines } from '@/utils/format';

/** One purchased book (view_book.php design, filled with the real book). */
export default function BookViewPage() {
  const { t } = useTranslation('shop');
  const { t: tc } = useTranslation();
  const { slug = '' } = useParams();
  const { data: book, isLoading, error } = useQuery({ queryKey: ['library', 'book', slug], queryFn: () => libraryApi.book(slug) });
  const { data: all } = useQuery({ queryKey: ['library', 'books'], queryFn: libraryApi.books });

  if (isLoading) return <Spinner page />;
  if (error instanceof ApiError && error.code === 'NOT_PURCHASED') return <NotPurchased slug={slug} />;
  if (error || !book) return <PageError error={error} />;

  const others = (all ?? []).filter((b) => b.slug !== book.slug).slice(0, 4);
  const confirmDownload = (e: React.MouseEvent) => {
    if (!window.confirm(t('view.confirm'))) e.preventDefault();
  };
  const details: [string, string][] = [
    [t('view.kPurchased'), longDate(book.purchasedAt)],
    ...(book.orderNumber ? ([[t('view.kOrder'), book.orderNumber]] as [string, string][]) : []),
    [t('view.kFormat'), 'PDF'],
    [t('view.kSize'), fileSize(book.fileSizeBytes)],
    [t('view.kPages'), book.pages ? String(book.pages) : '—'],
    [t('view.kLanguage'), /[ऀ-ॿ]/.test(book.title) ? t('view.hindi') : t('view.english')],
    [t('view.kPublished'), book.publishedYear ? String(book.publishedYear) : '—'],
    [t('view.kPublisher'), 'Sanyod.in'],
  ];

  return (
    <section className="section">
      <Seo title={book.title} />
      <div className="container">
        <nav className="crumbs" aria-label={tc('breadcrumb')}>
          <Link to="/">{tc('home')}</Link>
          <span>
            <Link to="/my-books">{t('myBooks')}</Link>
          </span>
          <span>{book.title}</span>
        </nav>
        <div className="row g-5">
          <div className="col-md-4">
            <div className="cover-frame mx-auto" style={{ maxWidth: 320 }}>
              <FitImage src={book.cover} alt={book.title} />
            </div>
          </div>
          <div className="col-md-8">
            <span className="chip sage mb-2">
              <i className="fas fa-check"></i> {t('view.inLibrary')}
            </span>
            <h1 className="deva mb-2">{book.title}</h1>
            <p className="lead">{t('by', { name: book.author })}</p>
            <div className="d-flex gap-2 flex-wrap mb-4">
              <Link to={`/my-books/${book.slug}/read`} className="btn btn-primary btn-lg">
                <i className="fas fa-book-open"></i> {t('view.read')}
              </Link>
              <a href={libraryApi.pdfUrl(book.slug, true)} className="btn btn-light btn-lg" onClick={confirmDownload}>
                <i className="fas fa-download text-saffron"></i> {t('view.download')}
              </a>
            </div>
            <div className="row g-4">
              <div className="col-lg-7">
                <div className="card-flat prose h-100">
                  <h2 className="h5 mb-3">{t('about')}</h2>
                  {nl2lines(book.description).map((line, i) => (
                    <span key={i}>
                      {i > 0 && <br />}
                      {line}
                    </span>
                  ))}
                </div>
              </div>
              <div className="col-lg-5">
                <div className="card-flat h-100">
                  <h2 className="h5 mb-3">{t('view.details')}</h2>
                  {details.map(([k, v]) => (
                    <div className="summary-line" key={k}>
                      <span className="text-muted">{k}</span>
                      <span className="text-ink fw-600 text-end">{v}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {others.length > 0 && (
          <div className="mt-4">
            <h2 className="h3 mb-4">{t('view.more')}</h2>
            <div className="row g-4">
              {others.map((b) => (
                <div className="col-6 col-md-3" key={b.id}>
                  <Link to={`/my-books/${b.slug}`} className="book-tile">
                    <div className="cover-frame">
                      <FitImage src={b.cover} />
                    </div>
                    <h3 className="h6 mt-2 deva">{b.title}</h3>
                  </Link>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export function NotPurchased({ slug }: { slug: string }) {
  const { t } = useTranslation('shop');
  return (
    <section className="section">
      <div className="container container-narrow">
        <div className="empty-state">
          <span className="icon-badge lg">
            <i className="fas fa-lock"></i>
          </span>
          <h1 className="h3">{t('view.notOwned')}</h1>
          <p>{t('view.notOwnedText')}</p>
          <Link to={`/books/${slug}`} className="btn btn-primary">
            {t('view.options')}
          </Link>
        </div>
      </div>
    </section>
  );
}
