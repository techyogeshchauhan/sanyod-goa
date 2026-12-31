import { useState } from 'react';
import { useAdminAuth } from './AdminAuth';
import { Field, FormSection, ImageInput } from './form';
import { confirmAction } from './ui';

/** State of the UPI ID and QR picture of a course or programme form. */
export function useUpiFields(saved: { upiId: string; qrImage: string | null } | null) {
  const { admin } = useAdminAuth();
  const [upiId, setUpiId] = useState(saved?.upiId ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [remove, setRemove] = useState(false);
  const before = saved?.upiId ?? '';
  const editable = admin?.role === 'superadmin';
  return {
    upiId,
    setUpiId,
    file,
    setFile,
    remove,
    setRemove,
    editable,
    savedQr: saved?.qrImage ?? null,
    changed: upiId.trim() !== before,
    /** Values and file to add to the form; empty for admins who may not change them. */
    values: editable ? { upiId: upiId.trim(), removeQrImage: remove && !file } : {},
    files: editable ? { qrImage: file } : {},
    /** Asks before money starts going somewhere else. */
    confirm: (title: string) =>
      editable && upiId.trim() !== before
        ? confirmUpiChange(title || 'this item', before || 'the site default UPI ID', upiId.trim() || 'the site default UPI ID')
        : Promise.resolve(true),
  };
}

/** `from` and `to` are UPI IDs or a phrase such as "the site default UPI ID"; empty means there is none. */
export function confirmUpiChange(what: string, from: string, to: string): Promise<boolean> {
  const text = to
    ? `New payments for ${what} will go to ${to}${from ? ` instead of ${from}` : ''}.`
    : `Customers will no longer be able to pay for ${what}, because there will be no UPI ID.`;
  return confirmAction('Change where payments go?', text, 'Yes, change it', true);
}

/** Only super admins may change where payments go; other admins see the UPI ID read-only. */
export function UpiFields({ upi, errors }: { upi: ReturnType<typeof useUpiFields>; errors: Record<string, string> }) {
  // A picture belongs to one UPI ID, so changing the ID drops the saved one.
  const current = upi.changed || upi.remove ? null : upi.savedQr;
  return (
    <FormSection title="Payment (UPI)">
      <Field
        className="col-md-6"
        label="UPI ID"
        hint={upi.editable ? 'Leave empty to use the site default from Settings.' : 'Only a super admin can change this.'}
        error={errors.upiId}
      >
        <input
          className="form-control"
          value={upi.upiId}
          onChange={(e) => upi.setUpiId(e.target.value)}
          placeholder="empty = site default"
          autoComplete="off"
          disabled={!upi.editable}
        />
      </Field>
      {upi.editable && (
        <div className="col-md-6">
          <ImageInput
            label="Own QR picture (optional)"
            hint="Without a picture, the page draws a QR code for the UPI ID and price."
            current={current}
            file={upi.file}
            onFile={upi.setFile}
            error={errors.qrImage}
          />
          {current && !upi.file && (
            <button type="button" className="btn btn-sm btn-row mt-2" onClick={() => upi.setRemove(true)}>
              Remove this picture
            </button>
          )}
        </div>
      )}
    </FormSection>
  );
}
