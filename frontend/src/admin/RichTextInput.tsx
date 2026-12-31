import { useState, type ComponentProps } from 'react';
import { RichText } from '@/components/common/RichText';

/** Long text with simple formatting, and a preview of how visitors see it. */
export function RichTextInput({ rows = 12, ...input }: ComponentProps<'textarea'> & { value: string }) {
  const [preview, setPreview] = useState(false);
  return (
    <>
      {preview ? (
        <div className="border rounded p-3 bg-white prose" style={{ minHeight: 200, maxHeight: 420, overflowY: 'auto' }} lang={input.lang}>
          <RichText text={input.value} />
        </div>
      ) : (
        <textarea className="form-control" rows={rows} {...input} />
      )}
      <div className="d-flex justify-content-between gap-3 mt-1">
        <div className="form-text mt-0">
          Empty line = new paragraph · <code>## Heading</code> · <code>- list</code> · <code>&gt; quote</code> · <code>**bold**</code> · <code>[text](https://…)</code>
        </div>
        <button type="button" className="btn btn-sm btn-outline-secondary flex-shrink-0" onClick={() => setPreview((p) => !p)}>
          {preview ? 'Edit text' : 'Preview'}
        </button>
      </div>
    </>
  );
}
