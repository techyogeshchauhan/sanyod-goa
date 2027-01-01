import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type Ref } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { SHIPPING_STATES } from '@shared/constants';
import { addressSchema } from '@shared/schemas/purchases';
import type { Address, BookDetail, BookPurchaseStatus, PaymentSummary } from '@shared/types/catalog';
import { ApiError } from '@/api/client';
import { canPay } from '@shared/utils/upi';
import { booksApi, paymentsApi, settingsApi } from '@/api/catalog';
import { AwardChips } from '@/components/books/AwardChips';
import { Seo } from '@/components/common/Seo';
import { PageError } from '@/components/common/PageState';
import { UpiPayBox } from '@/components/payments/UpiPayBox';
import { FitImage, Spinner, StatusChip } from '@/components/ui';
import { LANG } from '@/i18n/lang';
import { say } from '@/i18n/messages';
import { useAuth } from '@/providers/AuthProvider';
import NotFoundPage from '@/pages/NotFoundPage';
import { grouped, nl2lines, rupees } from '@/utils/format';

/** In the language of the site and in its alphabetical order; orders keep the English name. */
const STATES = SHIPPING_STATES.map((value) => ({ value, label: say(value) })).sort((a, b) => a.label.localeCompare(b.label, LANG));

type Option = 'pdf' | 'hardbook';

const EMPTY_ADDRESS: Address = { fullName: '', phone: '', address: '', city: '', state: '', pincode: '', landmark: '' };

/** Book details + purchase (books_details.php). Login required, as on live. */
export default function BookDetailPage() {
  const { t } = useTranslation('shop');
  const { t: tc } = useTranslation();
  const { slug = '' } = useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useQuery({ queryKey: ['book', slug], queryFn: () => booksApi.get(slug) });

  const { data: settings } = useQuery({ queryKey: ['settings'], queryFn: settingsApi.public, staleTime: 10 * 60 * 1000 });
  const [option, setOption] = useState<Option>('pdf');
  const [showPayment, setShowPayment] = useState(false);
  const [address, setAddress] = useState<Address>({ ...EMPTY_ADDRESS, fullName: user?.name ?? '' });
  const [invalid, setInvalid] = useState<Set<string>>(new Set());
  const [transactionId, setTransactionId] = useState('');
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ payment: PaymentSummary; emailSent: boolean } | null>(null);
  const checkoutRef = useRef<HTMLDivElement>(null);
  const successRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (success) window.setTimeout(() => successRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 200);
  }, [success]);

  if (isLoading) return <Spinner />;
  if (error instanceof ApiError && error.status === 404) return <NotFoundPage />;
  if (!data) return <PageError error={error} />;

  const { book, purchase } = data;
  const pdfPrice = book.pricePdf;
  const hardPrice = book.priceHardcopy;
  const price = option === 'pdf' ? pdfPrice : hardPrice;
  const payTo = option === 'pdf' ? data.payTo.pdf : data.payTo.hardcopy;
  const paymentConfigured = canPay(payTo);

  const pdfBlocked = Boolean(purchase?.canRead || purchase?.pdf === 'pending' || purchase?.pdf === 'approved');
  const hardBlocked = purchase?.hardcopy === 'pending' || purchase?.hardcopy === 'approved';
  // Lowest price still on offer, for the phone / tablet purchase bar.
  const offers = [!pdfBlocked ? pdfPrice : null, !hardBlocked && book.hardcopyAvailable ? hardPrice : null].filter(
    (p): p is number => p != null,
  );
  const fromPrice = offers.length > 0 ? Math.min(...offers) : null;

  function selectOption(next: Option) {
    if ((next === 'pdf' && (pdfBlocked || pdfPrice == null)) || (next === 'hardbook' && (hardBlocked || hardPrice == null || !book.hardcopyAvailable))) return;
    setOption(next);
    setShowPayment(true);
    setFormError(null);
    window.setTimeout(() => checkoutRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 250);
  }

  function onAddress(e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) {
    const { name } = e.target;
    let { value } = e.target;
    if (name === 'phone') value = value.replace(/\D/g, '').slice(0, 10);
    if (name === 'pincode') value = value.replace(/\D/g, '').slice(0, 6);
    setAddress((a) => ({ ...a, [name]: value }));
    setInvalid((s) => {
      const n = new Set(s);
      n.delete(name);
      return n;
    });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    let shippingAddress: Address | undefined;
    if (option === 'hardbook') {
      const parsed = addressSchema.safeParse(address);
      if (!parsed.success) {
        setInvalid(new Set(parsed.error.issues.map((i) => String(i.path[0]))));
        {
          const problem = parsed.error.issues[0]?.message;
          setFormError(problem ? say(problem) : t('pay.errorFields'));
        }
        document.getElementById('hardbook-address')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      shippingAddress = parsed.data;
    }
    if (transactionId.trim().length < 6) return setFormError(t('pay.errorTransaction'));
    if (!screenshot) return setFormError(t('pay.errorScreenshot'));
    setSubmitting(true);
    try {
      const result = await paymentsApi.create({
        itemType: option === 'pdf' ? 'book_pdf' : 'book_hardcopy',
        itemSlug: book.slug,
        upiTransactionId: transactionId.trim(),
        screenshot,
        shippingAddress,
      });
      setSuccess(result);
      setShowPayment(false);
      setTransactionId('');
      setScreenshot(null);
      if (fileRef.current) fileRef.current.value = '';
      await queryClient.invalidateQueries({ queryKey: ['book', slug] });
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
    } catch (err) {
      setFormError(err instanceof ApiError ? (err.fields ? (Object.values(err.fields)[0] ?? err.message) : err.message) : say('Something went wrong. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  }

  const field = (name: keyof Address) => `form-control${invalid.has(name) ? ' is-invalid' : ''}`;

  return (
    <section className="section">
      <Seo title={book.title} description={book.description.replace(/\s+/g, ' ').trim().slice(0, 160)} />
      <div className="container">
        <nav className="crumbs" aria-label={tc('breadcrumb')}>
          <Link to="/">{tc('home')}</Link>
          <span>
            <Link to="/books">{t('books')}</Link>
          </span>
          <span>{book.title}</span>
        </nav>

        {success && <SuccessAlert anchorRef={successRef} result={success} email={user?.email ?? ''} onClose={() => setSuccess(null)} />}

        <div className="row g-5">
          <div className="col-md-5 col-lg-4">
            <div className="sticky-aside">
              <div className="cover-frame book-cover-main mx-auto">
                <FitImage src={book.cover} alt={book.title} />
              </div>
            </div>
          </div>

          <div className="col-md-7 col-lg-8">
            <BookInfo book={book} />

            {/* Purchase options */}
            <h2 className="h3 mt-4 mb-3" id="formats">
              {t('detail.choose')}
            </h2>
            {!book.purchasable && (
              <div className="alert alert-warning">
                <i className="fas fa-info-circle me-2"></i>
                {settings?.contactEmail ? (
                  <Trans t={t} i18nKey="detail.soon" components={{ mail: <a href={`mailto:${settings.contactEmail}`}>{settings.contactEmail}</a> }} />
                ) : (
                  t('detail.soonNoMail')
                )}
              </div>
            )}
            <div className="row g-3">
              <div className="col-md-6">
                <div
                  className={`option-card${option === 'pdf' && showPayment ? ' active' : ''}${pdfBlocked ? ' locked' : ''}`}
                  id="pdf-option"
                  onClick={() => selectOption('pdf')}
                >
                  <div className="d-flex justify-content-between align-items-start mb-2">
                    <span className="icon-badge mb-0">
                      <i className="fas fa-file-pdf"></i>
                    </span>
                    <StatusBadge kind="pdf" purchase={purchase} />
                  </div>
                  <h3 className="h4 mb-1">{t('format.pdf')}</h3>
                  <div className="price my-2">{pdfPrice != null ? rupees(pdfPrice) : <span className="small text-muted">{t('detail.unavailable')}</span>}</div>
                  <ul className="check-list small mb-3">
                    <li>{t('detail.pdf1')}</li>
                    <li>{t('detail.pdf2')}</li>
                    <li>{t('detail.pdf3')}</li>
                    <li>{t('detail.pdf4')}</li>
                  </ul>
                  {purchase?.canRead ? (
                    <Link to={`/my-books/${book.slug}/read`} className="btn btn-success w-100" onClick={(e) => e.stopPropagation()}>
                      <i className="fas fa-book-open"></i> {t('detail.readNow')}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      className={`btn w-100 ${option === 'pdf' && showPayment ? 'btn-primary' : 'btn-outline-primary'}`}
                      disabled={pdfBlocked || pdfPrice == null}
                      onClick={(e) => {
                        e.stopPropagation();
                        selectOption('pdf');
                      }}
                    >
                      {purchase?.pdf === 'pending' ? (
                        <>
                          <i className="fas fa-clock"></i> {t('detail.pendingPdf')}
                        </>
                      ) : pdfPrice == null ? (
                        <>
                          <i className="fas fa-ban"></i> {t('detail.notNow')}
                        </>
                      ) : (
                        <>
                          <i className="fas fa-shopping-cart"></i> {t('detail.selectPdf')}
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
              <div className="col-md-6">
                <div
                  className={`option-card${option === 'hardbook' && showPayment ? ' active' : ''}${hardBlocked ? ' locked' : ''}`}
                  id="hardbook-option"
                  onClick={() => selectOption('hardbook')}
                >
                  <div className="d-flex justify-content-between align-items-start mb-2">
                    <span className="icon-badge indigo mb-0">
                      <i className="fas fa-book"></i>
                    </span>
                    <StatusBadge kind="hardbook" purchase={purchase} />
                  </div>
                  <h3 className="h4 mb-1">{t('detail.hardbookTitle')}</h3>
                  <div className="price my-2">{hardPrice != null ? rupees(hardPrice, false) : <span className="small text-muted">{t('detail.unavailable')}</span>}</div>
                  <ul className="check-list small mb-3">
                    <li>{t('detail.hard1')}</li>
                    <li>{t('detail.hard2')}</li>
                    <li>{t('detail.hard3')}</li>
                    <li>{t('detail.hard4')}</li>
                  </ul>
                  <button
                    type="button"
                    className={`btn w-100 ${option === 'hardbook' && showPayment ? 'btn-primary' : 'btn-outline-primary'}`}
                    disabled={hardBlocked || hardPrice == null || !book.hardcopyAvailable}
                    onClick={(e) => {
                      e.stopPropagation();
                      selectOption('hardbook');
                    }}
                  >
                    {!book.hardcopyAvailable || hardPrice == null ? (
                      <>
                        <i className="fas fa-ban"></i> {t('detail.notNow')}
                      </>
                    ) : purchase?.hardcopy === 'pending' ? (
                      <>
                        <i className="fas fa-clock"></i> {t('detail.pendingHard')}
                      </>
                    ) : hardBlocked ? (
                      <>
                        <i className="fas fa-truck"></i> {t(`order.${purchase?.hardcopyOrderStatus ?? 'processing'}`)}
                      </>
                    ) : (
                      <>
                        <i className="fas fa-shopping-cart"></i> {t('detail.selectHard')}
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            <PendingNotice purchase={purchase} />

            {showPayment && price != null && (
              <div ref={checkoutRef} className="mt-4" id="payment-section">
                {option === 'hardbook' && (
                  <div className="card-flat mb-4" id="hardbook-address">
                    <h3 className="h4 mb-1">
                      <i className="fas fa-shipping-fast text-saffron me-2"></i>{t('address.title')}
                    </h3>
                    <p className="text-muted small">{t('address.text')}</p>
                    <div className="row g-3">
                      <div className="col-md-6">
                        <label className="form-label" htmlFor="fullName">
                          {t('address.name')}
                        </label>
                        <input type="text" className={field('fullName')} id="fullName" name="fullName" autoComplete="name" value={address.fullName} onChange={onAddress} />
                      </div>
                      <div className="col-md-6">
                        <label className="form-label" htmlFor="phone">
                          {t('address.phone')}
                        </label>
                        <input type="tel" inputMode="numeric" className={field('phone')} id="phone" name="phone" autoComplete="tel" placeholder={t('address.phoneHint')} value={address.phone} onChange={onAddress} />
                      </div>
                      <div className="col-12">
                        <label className="form-label" htmlFor="address">
                          {t('address.address')}
                        </label>
                        <textarea className={field('address')} id="address" name="address" rows={2} autoComplete="street-address" placeholder={t('address.addressHint')} value={address.address} onChange={onAddress} />
                      </div>
                      <div className="col-md-5">
                        <label className="form-label" htmlFor="city">
                          {t('address.city')}
                        </label>
                        <input type="text" className={field('city')} id="city" name="city" autoComplete="address-level2" value={address.city} onChange={onAddress} />
                      </div>
                      <div className="col-md-4">
                        <label className="form-label" htmlFor="state">
                          {t('address.state')}
                        </label>
                        <select className={`form-select${invalid.has('state') ? ' is-invalid' : ''}`} id="state" name="state" value={address.state} onChange={onAddress}>
                          <option value="">{t('address.selectState')}</option>
                          {STATES.map((s) => (
                            <option key={s.value} value={s.value}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-md-3">
                        <label className="form-label" htmlFor="pincode">
                          {t('address.pincode')}
                        </label>
                        <input type="text" inputMode="numeric" className={field('pincode')} id="pincode" name="pincode" autoComplete="postal-code" value={address.pincode} onChange={onAddress} />
                      </div>
                      <div className="col-12">
                        <label className="form-label" htmlFor="landmark">
                          {t('address.landmark')} <span className="text-muted fw-normal">{t('address.optional')}</span>
                        </label>
                        <input type="text" className="form-control" id="landmark" name="landmark" placeholder={t('address.landmarkHint')} value={address.landmark ?? ''} onChange={onAddress} />
                      </div>
                    </div>
                  </div>
                )}

                <div className="card-flat">
                  <div className="row g-4">
                    <div className="col-md-5">
                      <h3 className="h4">{t('pay.summary')}</h3>
                      {option === 'pdf' ? (
                        <>
                          <div className="summary-line">
                            <span>{t('format.pdf')}</span>
                            <span>{rupees(pdfPrice ?? price, false)}</span>
                          </div>
                          <div className="summary-line">
                            <span>{t('pay.digital')}</span>
                            <span>{t('pay.free')}</span>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="summary-line">
                            <span>{t('format.hardbook')}</span>
                            <span>{rupees(price, false)}</span>
                          </div>
                          <div className="summary-line">
                            <span>{t('pay.shipping')}</span>
                            <span>{t('pay.free')}</span>
                          </div>
                        </>
                      )}
                      <div className="summary-line">
                        <span>{t('pay.fee')}</span>
                        <span>₹0</span>
                      </div>
                      <div className="summary-line total">
                        <span>{t('pay.total')}</span>
                        <span>{rupees(price, false)}</span>
                      </div>
                      <div className="alert alert-warning small mt-3 mb-0">
                        <i className="fas fa-clock me-1"></i>{' '}
                        <Trans t={t} i18nKey="pay.review" values={{ email: user?.email }} components={{ b: <strong /> }} />
                      </div>
                    </div>
                    <div className="col-md-7">
                      <h3 className="h4">{t('pay.title')}</h3>
                      <p className="text-muted small mb-3">
                        {option === 'pdf' ? t('pay.forPdf') : t('pay.forHard')}
                      </p>
                      <UpiPayBox payTo={payTo} amount={price} note={book.slug} />

                      <form onSubmit={onSubmit} id="payment-form" noValidate>
                        {formError && (
                          <div className="alert alert-danger" role="alert">
                            <i className="fas fa-exclamation-circle me-2"></i>
                            {formError}
                          </div>
                        )}
                        <div className="mb-3">
                          <label htmlFor="transaction_id" className="form-label">
                            {t('pay.transaction')}
                          </label>
                          <input
                            type="text"
                            className="form-control"
                            id="transaction_id"
                            name="transaction_id"
                            placeholder={t('pay.transactionHint')}
                            value={transactionId}
                            onChange={(e) => setTransactionId(e.target.value)}
                          />
                          <div className="form-text">{t('pay.transactionHelp')}</div>
                        </div>
                        <div className="mb-3">
                          <label htmlFor="screenshot" className="form-label">
                            {t('pay.screenshot')}
                          </label>
                          <input
                            ref={fileRef}
                            type="file"
                            className="form-control"
                            id="screenshot"
                            name="screenshot"
                            accept="image/*"
                            onChange={(e) => {
                              const file = e.target.files?.[0] ?? null;
                              if (file && file.size > 5 * 1024 * 1024) {
                                window.alert(t('pay.errorSize'));
                                e.target.value = '';
                                setScreenshot(null);
                                return;
                              }
                              setScreenshot(file);
                            }}
                          />
                          <div className="form-text">{t('pay.screenshotHelp')}</div>
                        </div>
                        <button type="submit" className="btn btn-primary btn-lg w-100" disabled={submitting || !paymentConfigured}>
                          {submitting ? (
                            <>
                              <span className="spinner-border spinner-border-sm text-white" role="status"></span> {t('pay.submitting')}
                            </>
                          ) : (
                            <>
                              <i className="fas fa-paper-plane"></i> {t('pay.submit')}
                            </>
                          )}
                        </button>
                        <p className="text-center text-muted small mt-2 mb-0">
                          {/* In a new tab, so that the filled-in form stays. */}
                          <Trans t={t} i18nKey="pay.terms" components={{ terms: <Link to="/terms" target="_blank" />, refunds: <Link to="/refunds" target="_blank" /> }} />
                        </p>
                      </form>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      {/* Phones and tablets: the formats sit below the long description; keep a way to them in reach. */}
      {book.purchasable && fromPrice != null && !showPayment && !success && (
        <div className="mobile-cta-bar" role="region" aria-label={t('pay.region')}>
          <div className="min-w-0">
            <span className="cta-label">{offers.length > 1 ? t('detail.from') : t('detail.price')}</span>
            <span className="price">{rupees(fromPrice, false)}</span>
          </div>
          <a href="#formats" className="btn btn-primary">
            <i className="fas fa-shopping-cart"></i> {t('detail.chooseShort')}
          </a>
        </div>
      )}
    </section>
  );
}

function BookInfo({ book }: { book: BookDetail }) {
  const { t } = useTranslation('shop');
  const full = Math.floor(book.rating ?? 0);
  const half = (book.rating ?? 0) - full >= 0.5;
  return (
    <div>
      <div className="eyebrow">{t('book')}</div>
      <h1 className="book-title deva mb-2">{book.title}</h1>
      {book.author && <p className="lead mb-3">{t('by', { name: book.author })}</p>}
      <AwardChips awards={book.awards} className="mb-3" />
      <ul className="meta-list mb-3">
        {book.pages && (
          <li>
            <i className="fas fa-book-open"></i>
            {t('detail.pages', { count: book.pages })}
          </li>
        )}
        {book.publishedYear && (
          <li>
            <i className="fas fa-calendar-alt"></i>
            {t('detail.published', { year: book.publishedYear })}
          </li>
        )}
        {book.pricePdf != null && <li><i className="fas fa-file-pdf"></i>{t('detail.pdfEdition')}</li>}
        {book.hardcopyAvailable && book.priceHardcopy != null && <li><i className="fas fa-book"></i>{t('detail.printedEdition')}</li>}
        {book.rating != null && (
          <li>
            <span className="text-warning">
              {Array.from({ length: 5 }, (_, i) => (
                <i key={i} className={i < full ? 'fas fa-star' : i === full && half ? 'fas fa-star-half-alt' : 'far fa-star'} style={{ color: 'inherit', width: 'auto' }}></i>
              ))}
            </span>
            {book.rating}
            {book.reviewCount ? ` ${t('detail.reviews', { number: grouped(book.reviewCount) })}` : ''}
          </li>
        )}
      </ul>
      <div className="card-flat prose">
        <h2 className="h5 mb-3">{t('about')}</h2>
        {nl2lines(book.description).map((line, i) => (
          <span key={i}>
            {i > 0 && <br />}
            {line}
          </span>
        ))}
      </div>
    </div>
  );
}

function StatusBadge({ kind, purchase }: { kind: Option; purchase: BookPurchaseStatus | null }) {
  const { t } = useTranslation('shop');
  if (!purchase) return null;
  if (kind === 'pdf') {
    if (purchase.canRead) return <StatusChip status="approved" label={t('detail.purchased')} />;
    if (purchase.pdf === 'pending') return <StatusChip status="pending" label={t('payment.pending')} />;
    if (purchase.pdf === 'rejected') return <StatusChip status="rejected" label={t('detail.rejected')} />;
    return null;
  }
  if (purchase.hardcopy === 'pending') return <StatusChip status="pending" label={t('payment.pending')} />;
  if (purchase.hardcopy === 'approved') return <StatusChip status={purchase.hardcopyOrderStatus ?? 'processing'} label={t(`order.${purchase.hardcopyOrderStatus ?? 'processing'}`)} />;
  if (purchase.hardcopy === 'rejected') return <StatusChip status="rejected" label={t('detail.rejected')} />;
  return null;
}

function PendingNotice({ purchase }: { purchase: BookPurchaseStatus | null }) {
  const { t } = useTranslation('shop');
  const pending = [purchase?.pdf === 'pending' && t('format.pdf'), purchase?.hardcopy === 'pending' && t('format.hardbook')].filter(Boolean);
  if (!pending.length) return null;
  return (
    <div className="card-flat mt-4">
      <h3 className="h5 mb-3">
        <i className="fas fa-hourglass-half text-saffron me-2"></i>{t('detail.review', { items: pending.join(' + ') })}
      </h3>
      <div className="steps">
        {[
          ['fas fa-check', t('detail.step1'), 'sage'],
          ['fas fa-search', t('detail.step2'), 'gold'],
          ['fas fa-envelope', t('detail.step3'), 'muted'],
        ].map(([icon, text, tone]) => (
          <div className="step align-items-center" key={text}>
            <span className={`step-num`} style={tone === 'sage' ? { background: 'var(--sage-50)', color: 'var(--sage)', borderColor: '#cfe3d4' } : tone === 'muted' ? { background: 'var(--surface-2)', color: 'var(--faint)', borderColor: 'var(--line)' } : undefined}>
              <i className={icon}></i>
            </span>
            <span>{text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function SuccessAlert({
  anchorRef,
  result,
  email,
  onClose,
}: {
  anchorRef: Ref<HTMLDivElement>;
  result: { payment: PaymentSummary; emailSent: boolean };
  email: string;
  onClose: () => void;
}) {
  const { t } = useTranslation('shop');
  const { t: tc } = useTranslation();
  const { payment, emailSent } = result;
  const isPdf = payment.itemType === 'book_pdf';
  return (
    <div ref={anchorRef} className="alert alert-success alert-dismissible mb-4 p-4" role="alert">
      <div className="d-flex gap-3">
        <span className="icon-badge sage mb-0">
          <i className="fas fa-check"></i>
        </span>
        <div className="flex-grow-1">
          <h2 className="h4 mb-2">{t('done.title')}</h2>
          <p className="mb-1">
            <Trans
              t={t}
              i18nKey="done.text"
              values={{ order: payment.orderNumber, transaction: payment.upiTransactionId, amount: rupees(payment.amount, false) }}
              components={{ b: <strong /> }}
            />
          </p>
          <p className="mb-3">
            {emailSent ? (
              <>
                <i className="fas fa-envelope me-1"></i> <Trans t={t} i18nKey="done.emailSent" values={{ email }} components={{ b: <strong /> }} />
              </>
            ) : (
              <>
                <i className="fas fa-exclamation-triangle me-1"></i> {t('done.emailLater')}
              </>
            )}{' '}
            {isPdf ? t('done.pdf') : t('done.hard')}
          </p>
          <div className="d-flex gap-2 flex-wrap">
            <Link to="/my-orders" className="btn btn-success btn-sm">
              <i className="fas fa-receipt"></i> {t('done.orders')}
            </Link>
            {isPdf && (
              <Link to="/my-books" className="btn btn-light btn-sm">
                <i className="fas fa-book"></i> {t('myBooksShort')}
              </Link>
            )}
          </div>
        </div>
      </div>
      <button type="button" className="btn-close" aria-label={tc('close')} onClick={onClose}></button>
    </div>
  );
}
