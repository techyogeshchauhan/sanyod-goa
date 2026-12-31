import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { AdminBook } from '@shared/types/admin';
import { adminApi, toFormData } from '../api';
import { AwardsInput, useAwards } from '../AwardsInput';
import { Check, Field, fieldErrors, FormActions, FormErrors, FormSection, ImageInput, rupeesInput } from '../form';
import { KeyFigures } from '../KeyFigures';
import { LangTabs, useLangTexts } from '../LangTexts';
import { ListPanel, SearchBox, StatusFilter, useAdminList, useEditing, type Column } from '../table';
import { AdminModal, confirmAction, DeleteButton, errorMessage, money, PageTitle, StatusBadge, toast, ViewButton } from '../ui';

export default function BooksPage() {
  const list = useAdminList<AdminBook>('books', '/books');
  const [editing, setEditing] = useEditing<AdminBook>();
  const qc = useQueryClient();

  async function remove(b: AdminBook) {
    if (!(await confirmAction('Delete this book?', `"${b.title}" will be removed permanently.`, 'Delete', true))) return;
    try {
      await adminApi.del(`/books/${b.id}`);
      toast('Book deleted');
      await qc.invalidateQueries({ queryKey: ['admin', 'books'] });
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }

  const columns: Column<AdminBook>[] = [
    { head: 'Cover', kind: 'thumb', cell: (b) => <img src={b.cover} alt="" className="admin-thumb" /> },
    {
      head: 'Title',
      kind: 'lead',
      cell: (b) => (
        <>
          <strong>{b.title}</strong>
          <small>
            /books/{b.slug}
            {b.legacyId ? ` (old id ${b.legacyId})` : ''}
          </small>
        </>
      ),
    },
    { head: 'PDF price', kind: 'num', cell: (b) => (b.pricePdf == null ? <span className="missing">not set</span> : money(b.pricePdf)) },
    {
      head: 'Hard copy',
      kind: 'num',
      cell: (b) => (!b.hardcopyAvailable ? 'unavailable' : b.priceHardcopy == null ? <span className="missing">not set</span> : money(b.priceHardcopy)),
    },
    { head: 'PDF file', cell: (b) => (b.hasPdf ? 'Uploaded' : <span className="missing">missing</span>) },
    { head: 'Sales', kind: 'num', cell: (b) => b.sales },
    { head: 'Status', cell: (b) => <StatusBadge status={b.isPublished ? 'published' : 'draft'} /> },
    {
      head: 'Actions',
      kind: 'actions',
      cell: (b) => (
        <>
          <button className="btn btn-sm btn-row" onClick={() => setEditing(b)}>
            Edit
          </button>
          <ViewButton name={b.title} href={`/books/${b.slug}`} />
          <DeleteButton name={b.title} onClick={() => void remove(b)} />
        </>
      ),
    },
  ];

  return (
    <>
      <PageTitle title="Books">
        <button className="btn btn-admin" onClick={() => setEditing('new')}>
          Add book
        </button>
      </PageTitle>
      <KeyFigures
        of={({ books: b }) => [
          { label: 'on the site', value: b.published, status: 'published' },
          { label: b.hidden === 1 ? 'draft' : 'drafts', value: b.hidden, status: 'draft' },
          { label: 'on the site without a PDF file', value: b.withoutPdf, bad: b.withoutPdf > 0 },
          { label: 'sold in 30 days', value: b.sold30 },
        ]}
        list={list}
      />
      <ListPanel list={list} columns={columns} empty="No books found.">
        <SearchBox value={list.q} onChange={list.setQ} placeholder="Title or author" />
        <StatusFilter value={list.status} onChange={list.setStatus} options={['published', 'draft']} />
      </ListPanel>
      {editing && <BookForm book={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

/** Fields that show their error next to the input; any other error is listed above the form. */
const BOOK_INLINE = ['title', 'author', 'slug', 'pricePdf', 'priceHardcopy', 'category', 'language', 'pages', 'publishedYear', 'rating', 'reviewCount', 'cover', 'pdf', 'sortOrder'];
const BOOK_LABELS: Record<string, string> = { description: 'Description', isPublished: 'Published', hardcopyAvailable: 'Hard copy available', isFeatured: 'Featured' };

function BookForm({ book, onClose }: { book: AdminBook | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [v, setV] = useState({
    slug: book?.slug ?? '',
    isFeatured: book?.isFeatured ?? false,
    pricePdf: rupeesInput(book?.pricePdf),
    priceHardcopy: rupeesInput(book?.priceHardcopy),
    hardcopyAvailable: book?.hardcopyAvailable ?? true,
    pages: book?.pages != null ? String(book.pages) : '',
    publishedYear: book?.publishedYear != null ? String(book.publishedYear) : '',
    rating: book?.rating != null ? String(book.rating) : '',
    reviewCount: book?.reviewCount != null ? String(book.reviewCount) : '',
    isPublished: book?.isPublished ?? true,
    sortOrder: String(book?.sortOrder ?? 0),
  });
  const tx = useLangTexts({ title: book?.title ?? '', author: book?.author ?? '', description: book?.description ?? '', category: book?.category ?? '', language: book?.language ?? '' }, book?.i18n);
  const awards = useAwards(book?.awards);
  const [cover, setCover] = useState<File | null>(null);
  const [pdf, setPdf] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setV((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value }));

  async function save() {
    setBusy(true);
    setErrors({});
    try {
      const data = toFormData({ ...v, ...tx.base, i18n: tx.i18n, awards: awards.value }, { cover, pdf });
      if (book) await adminApi.form('patch', `/books/${book.id}`, data);
      else await adminApi.form('post', '/books', data);
      toast(book ? 'Book saved' : 'Book added');
      await qc.invalidateQueries({ queryKey: ['admin', 'books'] });
      await qc.invalidateQueries({ queryKey: ['books'] });
      onClose();
    } catch (err) {
      setErrors(fieldErrors(err));
      toast(errorMessage(err), 'error');
      setBusy(false);
    }
  }


  return (
    <AdminModal
      title={book ? `Edit: ${book.title}` : 'Add book'}
      onClose={onClose}
      size="xl"
      footer={<FormActions save="Save book" busy={busy} onCancel={onClose} onSave={save} />}
    >
      <LangTabs texts={tx} />
      <FormErrors errors={errors} shown={[...BOOK_INLINE, ...Object.keys(errors).filter((k) => k.startsWith('awards'))]} labels={BOOK_LABELS} />
      <FormSection title="The book">
        <Field className="col-md-8" label="Title" required bilingual error={errors.title}>
          <input className="form-control" {...tx.input('title')} />
        </Field>
        <Field className="col-md-4" label="Author" bilingual error={errors.author}>
          <input className="form-control" {...tx.input('author')} />
        </Field>
        <Field className="col-12" label="Description" bilingual hint="Line breaks are kept on the book page.">
          <textarea className="form-control" rows={6} {...tx.input('description')} />
        </Field>
        <Field className="col-sm-6" label="Category" bilingual error={errors.category}>
          <input className="form-control" {...tx.input('category')} />
        </Field>
        <Field className="col-sm-6" label="Language of the book" bilingual error={errors.language}>
          <input className="form-control" {...tx.input('language')} />
        </Field>
        <Field className="col-sm-6" label="Pages" error={errors.pages}>
          <input className="form-control" inputMode="numeric" value={v.pages} onChange={set('pages')} />
        </Field>
        <Field className="col-sm-6" label="Published year" error={errors.publishedYear}>
          <input className="form-control" inputMode="numeric" value={v.publishedYear} onChange={set('publishedYear')} />
        </Field>
        <Field className="col-12" group label="Awards" hint="Only prizes the book has really won. They are shown on the book and on courses based on it.">
          <AwardsInput awards={awards} errors={errors} />
        </Field>
      </FormSection>
      <FormSection title="Price">
        <Field className="col-sm-6" label="PDF price (₹)" error={errors.pricePdf}>
          <input className="form-control" inputMode="decimal" value={v.pricePdf} onChange={set('pricePdf')} placeholder="empty = not for sale" />
        </Field>
        <Field className="col-sm-6" label="Hard copy price (₹)" error={errors.priceHardcopy}>
          <input className="form-control" inputMode="decimal" value={v.priceHardcopy} onChange={set('priceHardcopy')} placeholder="empty = not for sale" />
        </Field>
        <Check className="col-12" label="Hard copy available" checked={v.hardcopyAvailable} onChange={set('hardcopyAvailable')} />
      </FormSection>
      <FormSection title="Files">
        <div className="col-md-6">
          <ImageInput label="Cover image" required={!book} current={book?.cover} file={cover} onFile={setCover} error={errors.cover} />
        </div>
        <Field
          className="col-md-6"
          label="Book PDF"
          hint={`Private: only buyers can open it.${book?.hasPdf ? ' One is uploaded; choose a file to replace it.' : ''}`}
          error={errors.pdf}
        >
          <input type="file" className="form-control" accept="application/pdf" onChange={(e) => setPdf(e.target.files?.[0] ?? null)} />
        </Field>
      </FormSection>
      <FormSection title="On the website">
        <Field className="col-md-8" label="URL slug" error={errors.slug}>
          {(id) => (
            <div className="input-group">
              <span className="input-group-text">/books/</span>
              <input id={id} className="form-control" value={v.slug} onChange={set('slug')} placeholder="auto from title" />
            </div>
          )}
        </Field>
        <Field className="col-md-4" label="Sort order" error={errors.sortOrder}>
          <input className="form-control" inputMode="numeric" value={v.sortOrder} onChange={set('sortOrder')} />
        </Field>
        <Field className="col-sm-6 col-md-4" label="Rating (0-5)" error={errors.rating}>
          <input className="form-control" inputMode="decimal" value={v.rating} onChange={set('rating')} placeholder="hidden if empty" />
        </Field>
        <Field className="col-sm-6 col-md-4" label="Review count" error={errors.reviewCount}>
          <input className="form-control" inputMode="numeric" value={v.reviewCount} onChange={set('reviewCount')} />
        </Field>
        <Check className="col-12" label="Published (shown on the Books page)" checked={v.isPublished} onChange={set('isPublished')} />
        <Check className="col-12" label="Featured in Spiritual Library" checked={v.isFeatured} onChange={set('isFeatured')} />
      </FormSection>
    </AdminModal>
  );
}
