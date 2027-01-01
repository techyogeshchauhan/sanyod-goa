import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { booksApi } from '@/api/catalog';
import { AwardChips } from '@/components/books/AwardChips';
import { Seo } from '@/components/common/Seo';
import { EmptyState, FitImage, PageHero, Spinner } from '@/components/ui';

/** Books (books.php). Opening a book needs a login, as on live. */
export default function BooksPage() {
  const { t } = useTranslation('shop');
  const { data: books, isLoading } = useQuery({ queryKey: ['books'], queryFn: () => booksApi.list() });

  return (
    <>
      <Seo title={t('books')} description={t('list.lead')} />
      <PageHero
        crumbs={[{ label: t('books') }]}
        eyebrow={t('books')}
        title={t('books')}
        lead={t('list.lead')}
      />
      <section className="section">
        <div className="container">
          {isLoading && <Spinner page />}
          {books && books.length === 0 && <EmptyState icon="fas fa-book" title={t('list.emptyTitle')} text={t('list.emptyText')} />}
          <div className="row g-4">
            {books?.map((book) => (
              <div className="col-6 col-md-4 col-lg-3" key={book.id}>
                <Link to={`/books/${book.slug}`} className="book-tile reveal" aria-label={book.title}>
                  <div className="cover-frame">
                    <FitImage src={book.cover} loading="lazy" />
                  </div>
                  <h2 className="h5 mt-3 mb-1 deva">{book.title}</h2>
                  <div className="small text-muted">{book.author}</div>
                  <AwardChips awards={book.awards} className="mt-2" />
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
