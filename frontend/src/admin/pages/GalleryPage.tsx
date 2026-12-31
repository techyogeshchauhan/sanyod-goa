import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { AdminGalleryPhoto } from '@shared/types/gallery';
import { adminApi } from '../api';
import { confirmAction, QueryError, toast } from '../ui';

const galleryKey = ['admin', 'gallery'] as const;

export default function GalleryPage() {
  const client = useQueryClient();
  const { data: photos = [], isLoading, error, refetch } = useQuery({
    queryKey: galleryKey,
    queryFn: () => adminApi.get<AdminGalleryPhoto[]>('/gallery'),
  });
  const [editing, setEditing] = useState<AdminGalleryPhoto | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const editor = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!file) return setPreview('');
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function choose(photo: AdminGalleryPhoto | null) {
    setEditing(photo);
    setFile(null);
    setMessage('');
    editor.current?.reset();
    if (photo) editor.current?.scrollIntoView({ block: 'center' });
  }

  async function update(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    setMessage('');
    try {
      await action();
      await Promise.all([
        client.invalidateQueries({ queryKey: galleryKey }),
        client.invalidateQueries({ queryKey: ['gallery'] }),
      ]);
      choose(null);
      toast(success);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not save your changes.');
    } finally {
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (!String(data.get('captionHi')).trim() && !String(data.get('captionEn')).trim()) {
      setMessage('Describe the photo in Hindi or English.');
      return;
    }
    data.set('isPublished', String(data.has('isPublished')));
    if (!file) data.delete('image');
    void update(() => editing
      ? adminApi.form('put', `/gallery/${editing.id}`, data)
      : adminApi.form('post', '/gallery', data), 'Gallery saved');
  }

  async function remove(photo: AdminGalleryPhoto) {
    if (await confirmAction('Delete photo?', 'This removes the image from the gallery and deletes the file.', 'Delete', true)) {
      await update(() => adminApi.del(`/gallery/${photo.id}`), 'Photo deleted');
    }
  }

  const nextOrder = Math.min(9999, (photos.at(-1)?.sortOrder ?? 0) + 1);
  return (
    <>
      <div className="admin-page-title"><h1>Homepage gallery</h1></div>
      <p>Published photos appear below the homepage introduction artwork. Two or more photos start a slideshow.</p>
      {error && <QueryError error={error} onRetry={() => void refetch()} />}
      <div className="row g-4">
        <div className="col-lg-5">
          <form ref={editor} key={editing?.id ?? 'new'} onSubmit={save} className="card p-3">
            <h2 className="h5">{editing ? 'Edit photo' : 'Add photo'}</h2>
            <fieldset disabled={busy || isLoading}>
              {(preview || editing) && <img src={preview || editing?.image} alt="Selected photo" className="w-100 mb-2" style={{ height: 180, objectFit: 'contain' }} />}
              <label className="d-block mb-3">
                {editing ? 'Replace image (optional)' : 'Select image'}
                <input className="form-control mt-1" type="file" name="image" required={!editing}
                  accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              </label>
              <p className="small">Use a landscape photo for the best fit. Hidden photos are removed from the slider, but anyone with the image link can still open them.</p>
              <label className="d-block mb-2">Hindi caption
                <input className="form-control" name="captionHi" lang="hi" maxLength={200} defaultValue={editing?.captionHi} />
              </label>
              <label className="d-block mb-2">English caption
                <input className="form-control" name="captionEn" maxLength={200} defaultValue={editing?.captionEn} />
              </label>
              <p className="small">Enter at least one caption. It will be used for both languages if the other is blank.</p>
              <label className="d-block mb-3">Display order (lowest first)
                <input type="number" name="sortOrder" min={0} max={9999} required className="form-control"
                  key={editing?.id ?? nextOrder} defaultValue={editing?.sortOrder ?? nextOrder} />
              </label>
              <label className="d-block mb-3">
                <input type="checkbox" className="form-check-input me-2" name="isPublished" defaultChecked={editing?.isPublished ?? true} />
                Show on homepage
              </label>
              {message && <p role="alert" className="alert alert-danger">{message}</p>}
              <button className="btn btn-primary me-2" type="submit">{busy ? 'Saving…' : editing ? 'Save changes' : 'Add photo'}</button>
              {editing && <button type="button" className="btn btn-light" onClick={() => choose(null)}>Cancel</button>}
            </fieldset>
          </form>
        </div>
        <div className="col-lg-7">
          <h2 className="h5">Photos in display order</h2>
          {!isLoading && !error && !photos.length && <p>No photos yet. The gallery will appear when you publish your first photo.</p>}
          {photos.map((photo) => (
            <article className="card p-3 mb-3" key={photo.id}>
              <div className="d-flex gap-3 flex-wrap align-items-center">
                <img src={photo.image} alt="" width="132" height="94" loading="lazy" style={{ objectFit: 'contain' }} />
                <div style={{ flex: '1 1 180px', overflowWrap: 'anywhere' }}>
                  <strong>#{photo.sortOrder} · {photo.isPublished ? 'Published' : 'Hidden'}</strong>
                  <div lang="hi">{photo.captionHi}</div>
                  <div>{photo.captionEn}</div>
                  <button type="button" className="btn btn-sm btn-outline-primary me-2 mt-2" disabled={busy} onClick={() => choose(photo)}>Edit</button>
                  <button type="button" className="btn btn-sm btn-outline-danger mt-2" disabled={busy} onClick={() => void remove(photo)}>Delete</button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </>
  );
}
