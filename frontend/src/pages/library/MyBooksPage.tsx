import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { libraryApi } from '@/api/catalog';
import { PageError } from '@/components/common/PageState';
import { Seo } from '@/components/common/Seo';
import { EmptyState, FitImage, PageHero, Spinner } from '@/components/ui';
import { useAuth } from '@/providers/AuthProvider';
import { longDate } from '@/utils/format';

/** My Digital Library (my_books.php). */
export default function MyBooksPage() {
  const { t } = useTranslation('shop');
  const { user } = useAuth();
  const { data: books, isLoading, error } = useQuery({ queryKey: ['library', 'books'], queryFn: libraryApi.books });
  const confirmDownload = (e: React.MouseEvent) => {
    if (!window.confirm(t('view.confirm'))) e.preventDefault();
  };

  return (
    <>
      <Seo title={t('myBooks')} />
      <PageHero
        compact
        crumbs={[{ label: t('myBooks') }]}
        eyebrow={t('my.eyebrow')}
        title={t('my.title', { name: user?.name ?? t('my.reader') })}
        lead={t('my.lead')}
        actions={
          <>
            <Link to="/books" className="btn btn-primary">
              <i className="fas fa-book-open"></i> {t('browse')}
            </Link>
            <Link to="/my-orders" className="btn btn-light">
              <i className="fas fa-receipt text-saffron"></i> {t('myOrders2')}
            </Link>
          </>
        }
      />
      <section className="section">
        <div className="container">
          {isLoading && <Spinner page />}
          {error && <PageError error={error} />}
          {books && books.length === 0 && (
            <EmptyState icon="fas fa-book-open" title={t('my.emptyTitle')} text={t('my.emptyText')}>
              <Link to="/books" className="btn btn-primary">
                <i className="fas fa-shopping-cart"></i> {t('browse')}
              </Link>
            </EmptyState>
          )}
          {books && books.length > 0 && (
            <>
              <p className="text-muted mb-4">
                {t('my.count', { count: books.length })}
              </p>
              <div className="row g-4">
                {books.map((book) => (
                  <div className="col-md-6 col-lg-4" key={book.id}>
                    <article className="card-soft book-card reveal d-flex gap-3">
                      <Link to={`/my-books/${book.slug}`} className="flex-shrink-0" style={{ width: 96 }}>
                        <div className="cover-frame">
                          <FitImage src={book.cover} />
                        </div>
                      </Link>
                      <div className="d-flex flex-column min-w-0">
                        <h2 className="h5 mb-1 book-title deva">{book.title}</h2>
                        <div className="small text-muted mb-2">{t('by', { name: book.author })}</div>
                        <div className="small text-muted mb-3">
                          <i className="fas fa-calendar-check text-sage me-1"></i>
                          {t('view.purchased', { date: longDate(book.purchasedAt) })}
                        </div>
                        <div className="d-flex gap-2 flex-wrap mt-auto">
                          <Link to={`/my-books/${book.slug}/read`} className="btn btn-primary btn-sm">
                            <i className="fas fa-book-reader"></i> {t('view.read')}
                          </Link>
                          <a href={libraryApi.pdfUrl(book.slug, true)} className="btn btn-light btn-sm" onClick={confirmDownload} aria-label={t('my.downloadTitle', { title: book.title })}>
                            <i className="fas fa-download"></i>
                          </a>
                        </div>
                      </div>
                    </article>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </section>
    </>
  );
}
