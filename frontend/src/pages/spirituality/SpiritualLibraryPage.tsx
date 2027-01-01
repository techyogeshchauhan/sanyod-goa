import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import type { BookSummary } from '@shared/types/catalog';
import { booksApi, coursesApi } from '@/api/catalog';
import { PageError } from '@/components/common/PageState';
import { Seo } from '@/components/common/Seo';
import { CtaBand, EmptyState, FeatureCard, FitImage, PageHero, Section, Spinner, StatRow, type Tone } from '@/components/ui';
import { withTexts } from '@/i18n/withTexts';
import { rupees } from '@/utils/format';

const DIGITAL: { icon: string; to: string; tone: Tone }[] = [
  { icon: 'fas fa-book-reader', to: '/books', tone: 'indigo' },
  { icon: 'fas fa-headphones', to: '/courses', tone: 'saffron' },
  { icon: 'fas fa-download', to: '/books', tone: 'sage' },
];

type SearchParams = { q?: string; category?: string; language?: string; featured?: boolean };

function BookTiles({ books }: { books: BookSummary[] }) {
  return (
    <div className="row g-4">
      {books.map((book) => (
        <div className="col-sm-6 col-lg-4" key={book.id}>
          <Link to={`/books/${book.slug}`} className="card-soft hover reveal d-flex gap-3 text-decoration-none h-100">
            <div className="cover-frame flex-shrink-0" style={{ width: 96 }}>
              <FitImage src={book.cover} alt={book.title} loading="lazy" />
            </div>
            <div className="min-w-0">
              <h3 className="h5 mb-1 deva">{book.title}</h3>
              {book.author && <div className="small text-muted">{book.author}</div>}
              {(book.category || book.language) && (
                <div className="small text-muted mt-2">{[book.category, book.language].filter(Boolean).join(' · ')}</div>
              )}
            </div>
          </Link>
        </div>
      ))}
    </div>
  );
}

/** Spiritual Library: catalogue and filter options come from the database-backed books API. */
export default function SpiritualLibraryPage() {
  const { t } = useTranslation('spirituality');
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [language, setLanguage] = useState('');
  const [applied, setApplied] = useState<SearchParams | null>(null);
  const [searchError, setSearchError] = useState('');
  const { data: filters, isLoading: filtersLoading, error: filtersError } = useQuery({ queryKey: ['books', 'filters'], queryFn: booksApi.filters });
  const { data: books, isLoading: booksLoading, error: booksError } = useQuery({ queryKey: ['books'], queryFn: () => booksApi.list() });
  const search = useQuery({
    queryKey: ['library', 'search', applied],
    queryFn: () => booksApi.list(applied ?? {}),
    enabled: applied !== null,
  });
  // The numbers keep their place while they load, so the page doesn't jump.
  const count = (list?: unknown[]) => (list ? String(list.length) : '–');
  const featuredBooks = books?.filter((book) => book.isFeatured) ?? [];
  const courseQuery = useQuery({ queryKey: ['courses'], queryFn: coursesApi.list });

  function submitSearch(e: FormEvent) {
    e.preventDefault();
    setSearchError('');
    setApplied({ q: query.trim() || undefined, category: category || undefined, language: language || undefined });
  }

  function showFeatured() {
    setSearchError('');
    setApplied({ featured: true });
    document.getElementById('search-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function openRandomBook() {
    if (!books?.length) {
      setSearchError(t('library.noBooks'));
      return;
    }
    const index = Math.floor(Math.random() * books.length);
    const book = books[index];
    if (book) navigate(`/books/${book.slug}`);
  }

  return (
    <>
      <Seo title={t('library.title')} description={t('library.lead')} />
      <PageHero
        center
        crumbs={[{ label: t('crumb') }, { label: t('library.title') }]}
        deva="विद्याधनं सर्वधनप्रधानम्"
        title={t('library.title')}
        lead={t('library.lead')}
        actions={
          <>
            <a href="#explore" className="btn btn-primary btn-lg"><i className="fas fa-book-open"></i> {t('library.explore')}</a>
            <a href="#search" className="btn btn-light btn-lg"><i className="fas fa-search text-saffron"></i> {t('library.searchBooks')}</a>
          </>
        }
      >
        {!booksError && !filtersError && (
          <div className="mx-auto mt-4" style={{ maxWidth: 560 }}>
            <StatRow items={[{ value: count(books), label: t('library.books') }, { value: count(filters?.categories), label: t('library.categories') }, { value: count(filters?.languages), label: t('library.languages') }]} />
          </div>
        )}
      </PageHero>

      <Section id="explore" deva="ज्ञानविभागाः" title={t('library.byCategory.title')} lead={t('library.byCategory.lead')}>
        {filtersLoading && <Spinner page />}
        {booksError && <PageError error={booksError} />}
        {!filtersLoading && filters?.categories.length === 0 && <EmptyState icon="fas fa-book" title={t('library.byCategory.emptyTitle')} text={t('library.byCategory.emptyText')} />}
        <div className="row g-3 g-md-4 grid-compact">
          {filters?.categories.map((item) => (
            <div className="col-6 col-lg-3" key={item.value}>
              <FeatureCard icon="fas fa-book" title={item.label} text={t('library.byCategory.count', { count: item.count })} tone="indigo">
                <button type="button" className="btn btn-light btn-sm mt-2" onClick={() => { setCategory(item.value); setApplied({ category: item.value }); }}>
                  {t('library.byCategory.open')} <i className="fas fa-arrow-right ms-1"></i>
                </button>
              </FeatureCard>
            </div>
          ))}
        </div>
      </Section>

      <Section tone="alt" deva="प्रमुखग्रन्थाः" title={t('library.featured.title')} lead={t('library.featured.lead')}>
        {booksLoading && <Spinner />}
        {books && featuredBooks.length === 0 && <EmptyState icon="fas fa-star" title={t('library.featured.emptyTitle')} text={t('library.featured.emptyText')} />}
        {featuredBooks.length > 0 && <BookTiles books={featuredBooks} />}
      </Section>

      <Section deva="पुस्तकसंग्रहः" title={t('library.all.title')} lead={t('library.all.lead')}>
        {booksLoading && <Spinner />}
        {booksError && <PageError error={booksError} />}
        {books && books.length === 0 && <EmptyState icon="fas fa-book" title={t('library.all.emptyTitle')} text={t('library.all.emptyText')} />}
        {books && books.length > 0 && <BookTiles books={books} />}
      </Section>

      <Section tone="alt" deva="आभासीपुस्तकालयः" title={t('library.digital.title')} lead={t('library.digital.lead')}>
        <div className="row g-3 g-md-4 list-compact">
          {withTexts(DIGITAL, t('library.digital.items', { returnObjects: true })).map((item) => (
            <div className="col-md-4" key={item.title}>
              <FeatureCard icon={item.icon} title={item.title} text={item.text} tone={item.tone}>
                <Link to={item.to} className="btn btn-light btn-sm mt-3">{item.cta}</Link>
              </FeatureCard>
            </div>
          ))}
        </div>
      </Section>

      <Section id="search" deva="अन्वेषण" title={t('library.search.title')} lead={t('library.search.lead')}>
        <form className="card-flat container-narrow reveal" onSubmit={submitSearch} role="search">
          {searchError && <div className="alert alert-warning" role="status">{searchError}</div>}
          <div className="input-group mb-3">
            <span className="input-group-text"><i className="fas fa-search"></i></span>
            <input className="form-control" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('library.searchBooks')} aria-label={t('library.search.label')} />
            <button className="btn btn-primary" type="submit">{t('library.search.button')}</button>
          </div>
          <div className="row g-3">
            <div className="col-md-6">
              <label className="form-label" htmlFor="library-category">{t('library.search.category')}</label>
              <select id="library-category" className="form-select" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">{t('library.search.allCategories')}</option>
                {filters?.categories.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </div>
            <div className="col-md-6">
              <label className="form-label" htmlFor="library-language">{t('library.search.language')}</label>
              <select id="library-language" className="form-select" value={language} onChange={(e) => setLanguage(e.target.value)}>
                <option value="">{t('library.search.allLanguages')}</option>
                {filters?.languages.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </div>
          </div>
          <div className="d-flex gap-2 justify-content-center flex-wrap mt-4">
            <button type="button" className="btn btn-light" onClick={openRandomBook}><i className="fas fa-random text-saffron"></i> {t('library.search.random')}</button>
            <button type="button" className="btn btn-primary" onClick={showFeatured}><i className="fas fa-star"></i> {t('library.search.featured')}</button>
          </div>
        </form>
        <div id="search-results" className="container mt-4">
          {search.isFetching && <Spinner />}
          {search.error && <PageError error={search.error} />}
          {search.data && search.data.length === 0 && <EmptyState icon="fas fa-search" title={t('library.search.noneTitle')} text={t('library.search.noneText')} />}
          {search.data && search.data.length > 0 && <BookTiles books={search.data} />}
        </div>
      </Section>

      <Section deva="अध्ययनसाधनानि" title={t('library.courses.title')} lead={t('library.courses.lead')}>
        {courseQuery.isLoading && <Spinner />}
        {courseQuery.error && <PageError error={courseQuery.error} />}
        {courseQuery.data && courseQuery.data.length === 0 && <EmptyState icon="fas fa-graduation-cap" title={t('library.courses.emptyTitle')} text={t('library.courses.emptyText')} />}
        <div className="row g-4">
          {courseQuery.data?.map((course) => (
            <div className="col-sm-6 col-lg-4" key={course.id}>
              <article className="card-soft card-media hover reveal d-flex flex-column">
                <div className="media"><FitImage src={course.image} alt={course.title} loading="lazy" /></div>
                <div className="body">
                  <h3 className="h4">{course.title}</h3>
                  <p className="text-muted small">{course.description}</p>
                  <div className="d-flex justify-content-between align-items-center mt-auto">
                    <span className="fw-600">{rupees(course.price, false)}</span>
                    <Link to={`/courses/${course.slug}`} className="btn btn-light btn-sm">{t('library.courses.view')}</Link>
                  </div>
                </div>
              </article>
            </div>
          ))}
        </div>
      </Section>

      <section className="section">
        <div className="container">
          <CtaBand
            deva="पुस्तकस्था तु या विद्या परहस्तगतं धनम्"
            title={t('library.cta.title')}
            lead={t('library.cta.lead')}
            actions={
              <>
                <Link to="/register" className="btn btn-primary btn-lg"><i className="fas fa-user-plus"></i> {t('library.cta.account')}</Link>
                <Link to="/books" className="btn btn-outline-light btn-lg"><i className="fas fa-bookmark"></i> {t('library.cta.books')}</Link>
              </>
            }
          />
        </div>
      </section>
    </>
  );
}
