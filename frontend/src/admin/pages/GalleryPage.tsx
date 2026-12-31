import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { AdminGalleryPhoto } from '@shared/types/gallery';
import { adminApi, toFormData } from '../api';
import { Check, Field, fieldErrors, FormActions, FormErrors, FormSection, ImageInput } from '../form';
import { DataTable, useEditing, type Column } from '../table';
import { AdminModal, confirmAction, DeleteButton, errorMessage, Loading, PageTitle, QueryError, StatusBadge, toast } from '../ui';

const MAX_ORDER = 9999;
const caption = (p: AdminGalleryPhoto) => p.captionEn || p.captionHi;

/** Photos of the slideshow on the home page. */
export default function GalleryPage() {
  const qc = useQueryClient();
  const { data: photos, isLoading, error, refetch } = useQuery({
    queryKey: ['admin', 'gallery'],
    queryFn: () => adminApi.get<AdminGalleryPhoto[]>('/gallery'),
  });
  const [editing, setEditing] = useEditing<AdminGalleryPhoto>();

  async function remove(p: AdminGalleryPhoto) {
    if (!(await confirmAction('Delete this photo?', `"${caption(p)}" and its file will be removed permanently.`, 'Delete', true))) return;
    try {
      await adminApi.del(`/gallery/${p.id}`);
      toast('Photo deleted');
      await qc.invalidateQueries({ queryKey: ['admin', 'gallery'] });
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }

  const columns: Column<AdminGalleryPhoto>[] = [
    { head: 'Photo', kind: 'thumb', cell: (p) => <img src={p.image} alt="" className="admin-thumb admin-thumb-lg" loading="lazy" /> },
    {
      head: 'Caption',
      kind: 'lead',
      cell: (p) => (
        <>
          <strong lang={p.captionEn ? 'en' : 'hi'}>{caption(p)}</strong>
          {p.captionEn && p.captionHi && <small lang="hi">{p.captionHi}</small>}
        </>
      ),
    },
    { head: 'Position', kind: 'num', cell: (p) => p.sortOrder },
    { head: 'Status', cell: (p) => <StatusBadge status={p.isPublished ? 'published' : 'hidden'} /> },
    {
      head: 'Actions',
      kind: 'actions',
      cell: (p) => (
        <>
          <button className="btn btn-sm btn-row" onClick={() => setEditing(p)}>
            Edit
          </button>
          <DeleteButton name={caption(p)} onClick={() => void remove(p)} />
        </>
      ),
    },
  ];

  const last = photos?.at(-1)?.sortOrder ?? 0;
  return (
    <>
      <PageTitle title="Home page gallery">
        <button className="btn btn-admin" disabled={!photos} onClick={() => setEditing('new')}>
          Add photo
        </button>
      </PageTitle>
      <p className="text-muted">Published photos appear on the home page, below the opening picture. Two or more become a slideshow.</p>
      <section className="admin-panel is-list">
        {error && <QueryError error={error} onRetry={() => void refetch()} />}
        {isLoading && <Loading />}
        {photos && <DataTable rows={photos} columns={columns} empty="No photos yet. The gallery appears on the home page with the first published photo." />}
      </section>
      {editing && photos && (
        <PhotoForm photo={editing === 'new' ? null : editing} position={Math.min(MAX_ORDER, last + 1)} onClose={() => setEditing(null)} />
      )}
    </>
  );
}

/** `position`: suggested for a new photo, after the last one. */
function PhotoForm({ photo, position, onClose }: { photo: AdminGalleryPhoto | null; position: number; onClose: () => void }) {
  const qc = useQueryClient();
  const [v, setV] = useState({
    captionHi: photo?.captionHi ?? '',
    captionEn: photo?.captionEn ?? '',
    sortOrder: String(photo?.sortOrder ?? position),
    isPublished: photo?.isPublished ?? true,
  });
  const [image, setImage] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: 'captionHi' | 'captionEn' | 'sortOrder') => (e: React.ChangeEvent<HTMLInputElement>) => setV((s) => ({ ...s, [k]: e.target.value }));

  async function save() {
    setBusy(true);
    setErrors({});
    try {
      const data = toFormData(v, { image });
      if (photo) await adminApi.form('put', `/gallery/${photo.id}`, data);
      else await adminApi.form('post', '/gallery', data);
      toast('Photo saved');
      await qc.invalidateQueries({ queryKey: ['admin', 'gallery'] });
      await qc.invalidateQueries({ queryKey: ['gallery'] });
      onClose();
    } catch (e) {
      setErrors(fieldErrors(e));
      toast(errorMessage(e), 'error');
      setBusy(false);
    }
  }

  return (
    <AdminModal
      title={photo ? `Edit: ${caption(photo)}` : 'Add photo'}
      onClose={onClose}
      footer={<FormActions save="Save photo" busy={busy} onCancel={onClose} onSave={save} />}
    >
      <FormErrors errors={errors} shown={['image', 'captionHi', 'captionEn', 'sortOrder']} />
      <FormSection title="Photo">
        <div className="col-12">
          <ImageInput
            label="Photo"
            required={!photo}
            current={photo?.image}
            file={image}
            onFile={setImage}
            accept="image/jpeg,image/png,image/webp,image/gif"
            hint="JPG, PNG, WebP or GIF, at most 5 MB. Landscape photos fill the space best."
            error={errors.image}
          />
        </div>
      </FormSection>
      <FormSection title="Caption" hint="One is enough; visitors in the other language then see it too.">
        <Field className="col-12" label="Hindi caption" error={errors.captionHi}>
          <input className="form-control" lang="hi" maxLength={200} value={v.captionHi} onChange={set('captionHi')} />
        </Field>
        <Field className="col-12" label="English caption" error={errors.captionEn}>
          <input className="form-control" maxLength={200} value={v.captionEn} onChange={set('captionEn')} />
        </Field>
      </FormSection>
      <FormSection title="On the home page">
        <Field className="col-sm-6" label="Position" hint="The lowest number comes first." error={errors.sortOrder}>
          <input className="form-control" inputMode="numeric" value={v.sortOrder} onChange={set('sortOrder')} />
        </Field>
        <Check
          className="col-12"
          label="Published (shown on the home page)"
          checked={v.isPublished}
          onChange={(e) => setV((s) => ({ ...s, isPublished: e.target.checked }))}
        />
        <p className="col-12 form-text mb-0">A hidden photo leaves the home page, but anyone who has the address of its file can still open it. Delete it to remove the file.</p>
      </FormSection>
    </AdminModal>
  );
}
