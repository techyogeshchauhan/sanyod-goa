import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { DoctorCategory, DoctorSummary } from '@shared/types/catalog';
import { DoctorPhoto } from '@/components/common/DoctorPhoto';
import { rupees } from '@/utils/format';

/** `category`: whose list of diseases to show; without it, the doctor's first one. */
function DoctorCard({ doctor: d, category }: { doctor: DoctorSummary; category?: DoctorCategory }) {
  const { t } = useTranslation('health');
  const shown = d.categories.find((c) => c.category === category) ?? d.categories[0];
  return (
    <Link to={`/health/doctors/${d.slug}`} className="card-soft hover reveal d-flex flex-column doctor-card text-decoration-none">
      <div className="d-flex gap-3 align-items-center mb-3">
        <span className="doctor-avatar">
          <DoctorPhoto src={d.photo} alt="" />
        </span>
        <div className="min-w-0">
          <h3 className="h5 mb-1">{t('doctor', { name: d.name })}</h3>
          <div className="small text-muted">{[d.qualification, d.experienceYears != null && t('experience', { count: d.experienceYears })].filter(Boolean).join(' · ')}</div>
        </div>
      </div>
      <p className="small text-muted deva clamp-3">{shown?.specialisations}</p>
      <div className="d-flex justify-content-between align-items-center mt-auto pt-2">
        <span>
          <span className="small text-muted">{t('fee')} </span>
          <span className="fw-600 text-ink">{rupees(d.fee, false)}</span>
        </span>
        <span className="btn btn-light btn-sm btn-detail">
          {t('viewProfile')} <i className="fas fa-arrow-right"></i>
        </span>
      </div>
    </Link>
  );
}

export function DoctorGrid({ doctors, category }: { doctors: DoctorSummary[]; category?: DoctorCategory }) {
  return (
    <div className="row g-4">
      {doctors.map((d) => (
        <div className="col-md-6 col-lg-4" key={d.id}>
          <DoctorCard doctor={d} category={category} />
        </div>
      ))}
    </div>
  );
}
