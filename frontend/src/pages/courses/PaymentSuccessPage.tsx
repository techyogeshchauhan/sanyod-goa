import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { paymentsApi } from '@/api/catalog';
import { PageError } from '@/components/common/PageState';
import { Seo } from '@/components/common/Seo';
import { Spinner, StatusChip } from '@/components/ui';

/** "Payment Submitted Successfully!" (payment_success.php). */
export default function PaymentSuccessPage() {
  const { t } = useTranslation('shop');
  const [params] = useSearchParams();
  const id = params.get('id') ?? '';
  const valid = /^[a-f0-9]{24}$/i.test(id);
  const { data: payment, isLoading, error } = useQuery({ queryKey: ['payment', id], queryFn: () => paymentsApi.get(id), enabled: valid });

  // Live redirected to courses.php when there was no payment to show.
  if (!valid) return <Navigate to="/courses" replace />;
  if (isLoading) return <Spinner page />;
  if (error || !payment) return <PageError error={error} />;

  return (
    <section className="section">
      <Seo title={t('success.title')} />
      <div className="container container-narrow">
        <div className="card-flat text-center p-4 p-md-5">
          <span className="icon-badge sage lg">
            <i className={payment.status === 'approved' ? 'fa fa-check-circle' : 'fa fa-clock'}></i>
          </span>
          <h2 className="mb-2">{t('success.title')}</h2>
          <p className="lead mb-4">{t('success.text')}</p>
          <div className="row g-3 text-start mb-4">
            <div className="col-md-6">
              <div className="card-soft">
                <div className="small text-muted mb-1">
                  <i className="fa fa-receipt me-1"></i> {t('success.id')}
                </div>
                <div className="card-body p-0">
                  <p className="h5 mb-0">#{payment.orderNumber}</p>
                </div>
              </div>
            </div>
            <div className="col-md-6">
              <div className="card-soft">
                <div className="small text-muted mb-1">
                  <i className="fa fa-clock me-1"></i> {t('success.status')}
                </div>
                <StatusChip status={payment.status} label={t(`payment.${payment.status}`)} />
              </div>
            </div>
          </div>
          <div className="d-flex gap-2 justify-content-center flex-wrap">
            <Link to="/my-courses" className="btn btn-primary">
              <i className="fa fa-book"></i> {t('success.courses')}
            </Link>
            <Link to="/my-orders" className="btn btn-light">
              <i className="fa fa-history text-saffron"></i> {t('success.orders')}
            </Link>
          </div>
          <p className="small text-muted mt-4 mb-0">{t('success.email')}</p>
        </div>
      </div>
    </section>
  );
}
