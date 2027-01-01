import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { formatRupees } from '@shared/utils/text';
import { canPay } from '@shared/utils/upi';
import { courseDetailApi, paymentsApi } from '@/api/catalog';
import { ApiError } from '@/api/client';
import { PageError } from '@/components/common/PageState';
import { Seo } from '@/components/common/Seo';
import { TermsNote } from '@/components/common/TermsNote';
import { CoursePrice } from '@/components/courses/CourseCard';
import { UpiPayBox } from '@/components/payments/UpiPayBox';
import { EmptyState, FitImage, Spinner } from '@/components/ui';
import { useAuth } from '@/providers/AuthProvider';
import NotFoundPage from '@/pages/NotFoundPage';

const METHODS: { id: 'upi'; icon: string; name: string }[] = [
  { id: 'upi', icon: 'fa fa-mobile-alt', name: 'UPI' },
];

/** Course purchase (payment.php): method, transaction ID and screenshot, approved by the admin. */
export default function CoursePaymentPage() {
  const { t } = useTranslation('courses');
  const { t: tc } = useTranslation();
  const { t: tp } = useTranslation('payments');
  const { slug = '' } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useQuery({ queryKey: ['course', slug, true], queryFn: () => courseDetailApi.get(slug) });
  const [method, setMethod] = useState<'upi' | null>(null);
  const [transactionId, setTransactionId] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  if (isLoading) return <Spinner page />;
  if (error instanceof ApiError && error.status === 404) return <NotFoundPage />;
  if (error || !data) return <PageError error={error} />;
  const { course, payTo, purchase } = data;
  if (course.videoCount === 0 && !purchase?.canWatch && purchase?.status !== 'pending') {
    return (
      <section className="section">
        <div className="container">
          <EmptyState icon="fa fa-clock" title={t('pay.soonTitle')} text={t('pay.soonText')}>
            <Link to={`/courses/${course.slug}`} className="btn btn-light">
              {t('pay.courseDetails')}
            </Link>
            <Link to="/courses" className="btn btn-primary">
              {t('browse')}
            </Link>
          </EmptyState>
        </div>
      </section>
    );
  }
  const amount = formatRupees(course.price, false);
  const paymentConfigured = canPay(payTo);

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) {
      setFormError(t('pay.errorSize'));
      e.target.value = '';
      return;
    }
    setFormError(null);
    setFile(f);
    const reader = new FileReader();
    reader.onload = (ev) => setPreview(String(ev.target?.result ?? ''));
    reader.readAsDataURL(f);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!method) return setFormError(t('pay.errorMethod'));
    if (!paymentConfigured) return setFormError(tp('notConfigured'));
    if (!transactionId.trim()) return setFormError(t('pay.errorTransaction'));
    if (!file) return setFormError(t('pay.errorScreenshot'));
    setSubmitting(true);
    try {
      const { payment } = await paymentsApi.create({ itemType: 'course', itemSlug: course.slug, upiTransactionId: transactionId.trim(), paymentMethod: method, screenshot: file });
      void queryClient.invalidateQueries({ queryKey: ['course', slug] });
      void queryClient.invalidateQueries({ queryKey: ['payments'] });
      navigate(`/payment/success?id=${payment.id}`, { replace: true });
    } catch (err) {
      setFormError(err instanceof ApiError ? (err.fields ? (Object.values(err.fields)[0] ?? err.message) : err.message) : t('pay.errorOther'));
      setSubmitting(false);
    }
  }

  const blocked = purchase?.canWatch || purchase?.status === 'pending';

  return (
    <section className="section">
      <Seo title={t('pay.title')} />
      <div className="container">
        <nav className="crumbs" aria-label={tc('breadcrumb')}>
          <Link to="/">{tc('home')}</Link>
          <span>
            <Link to="/courses">{t('title')}</Link>
          </span>
          <span>
            <Link to={`/courses/${course.slug}`}>{course.title}</Link>
          </span>
          <span>{t('pay.crumb')}</span>
        </nav>
        <h1 className="h2 mb-4">{t('pay.title')}</h1>
        <div className="row g-5">
          <div className="col-lg-5 order-lg-2">
            <div className="card-flat sticky-aside">
              <div className="split-media mb-3" style={{ aspectRatio: '16 / 9' }}>
                <FitImage src={course.image} />
              </div>
              <h2 className="h4 deva">{course.title}</h2>
              <div className="d-flex align-items-baseline gap-2 flex-wrap mb-3">
                <CoursePrice course={course} />
              </div>
              <div className="summary-line">
                <span className="text-muted">{t('pay.name')}</span>
                <span className="text-ink fw-600">{user?.name}</span>
              </div>
              <div className="summary-line">
                <span className="text-muted">{t('pay.email')}</span>
                <span className="text-ink fw-600 text-break text-end">{user?.email}</span>
              </div>
              <h3 className="h6 mt-4 mb-3">{t('getTitle')}</h3>
              <ul className="check-list small">
                <li>{t('pay.getLessons', { count: course.videoCount })}</li>
                <li>{t('pay.getResources')}</li>
                {course.hasCertificate && <li>{t('getCertificate')}</li>}
                <li>{t('getSupport')}</li>
              </ul>
            </div>
          </div>

          <div className="col-lg-7 order-lg-1">
            {blocked ? (
              <div className="card-flat">
                <span className="icon-badge sage">
                  <i className="fa fa-check"></i>
                </span>
                <h2 className="h4">{t(purchase?.canWatch ? 'pay.ownedTitle' : 'pay.sentTitle')}</h2>
                <p className="text-muted">
                  {t(purchase?.canWatch ? 'pay.ownedText' : 'pay.sentText')}
                </p>
                <Link to={purchase?.canWatch ? `/courses/${course.slug}` : '/my-orders'} className="btn btn-primary">
                  {t(purchase?.canWatch ? 'pay.goToCourse' : 'pay.viewOrders')}
                </Link>
              </div>
            ) : (
              <form id="paymentForm" className="card-flat" onSubmit={onSubmit} noValidate>
                <div className="alert alert-info small">
                  <i className="fa fa-info-circle me-1"></i> {t('pay.intro')}
                </div>
                {formError && (
                  <div className="alert alert-danger">
                    <i className="fa fa-exclamation-circle me-1"></i> {formError}
                  </div>
                )}
                {!paymentConfigured && <div className="alert alert-warning">{tp('notConfigured')}</div>}
                <h2 className="h5 mb-3">{t('pay.method')}</h2>
                <div className="row g-2 mb-4">
                  {METHODS.map((m) => (
                    <div className="col-6 col-md-3" key={m.id}>
                      <div
                        className={`option-card payment-method text-center p-3${method === m.id ? ' active selected' : ''}`}
                        data-method={m.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setMethod(m.id)}
                        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setMethod(m.id)}
                      >
                        <i className={`${m.icon} fa-lg text-saffron mb-2 d-block`}></i>
                        <span className="small fw-600 text-ink">{m.name}</span>
                      </div>
                    </div>
                  ))}
                </div>

                {method && (
                  <>
                    <h2 className="h5 mb-3">{t('pay.payStep', { amount })}</h2>
                    <div id="paymentInstructions" className="mb-4">
                      <UpiPayBox payTo={payTo} amount={course.price} note={course.slug} />
                      <p className="small text-muted mb-0">{t('pay.payHint')}</p>
                    </div>

                    <h2 className="h5 mb-3">{t('pay.confirmStep')}</h2>
                    <div className="mb-3">
                      <label className="form-label" htmlFor="transaction_id">
                        {t('pay.transactionId')}
                      </label>
                      <input type="text" className="form-control" id="transaction_id" placeholder={t('pay.transactionHint')} value={transactionId} onChange={(e) => setTransactionId(e.target.value)} />
                    </div>
                    <div className="mb-4">
                      <span className="form-label d-block">{t('pay.screenshot')}</span>
                      <label className="dropzone" htmlFor="screenshot">
                        {file && preview ? (
                          <>
                            <img src={preview} alt={t('pay.screenshotAlt')} style={{ maxHeight: 160, borderRadius: 10 }} />
                            <div className="small text-sage fw-600 mt-2">
                              <i className="fa fa-check-circle"></i> {file.name}
                            </div>
                          </>
                        ) : (
                          <>
                            <i className="fa fa-cloud-upload-alt fa-2x text-saffron mb-2"></i>
                            <div className="fw-600 text-ink">{t('pay.upload')}</div>
                            <div className="small text-muted">{t('pay.uploadHint')}</div>
                          </>
                        )}
                        <input type="file" id="screenshot" accept="image/*" className="d-none" onChange={onFile} />
                      </label>
                    </div>
                  </>
                )}

                <button type="submit" className="btn btn-primary btn-lg w-100" id="submitBtn" disabled={!method || submitting || !paymentConfigured}>
                  {submitting ? (
                    <>
                      <span className="spinner-border spinner-border-sm text-white" role="status"></span> {t('pay.submitting')}
                    </>
                  ) : (
                    <>
                      <i className="fa fa-lock"></i> {t('pay.submit', { amount })}
                    </>
                  )}
                </button>
                <TermsNote kind="order" />
                <p className="text-center small text-muted mt-2 mb-0">
                  <i className="fa fa-shield-alt me-1"></i> {t('pay.secure')}
                </p>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
