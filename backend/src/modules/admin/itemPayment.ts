import type { Request } from 'express';
import type { Types } from 'mongoose';
import { sessionAdmin } from '../../middleware/auth';
import { uploadedFile } from '../../middleware/upload';
import { deleteStored, saveUpload } from '../../services/storage';
import { badRequest, forbidden } from '../../utils/errors';
import { audit } from './helpers';

export interface ItemPayment {
  upiId: string;
  qrImage: string;
}

/** Uploaded files have a storage key; pictures that came with the old site start with "/" and are kept. */
const deleteQr = (key: string | null | undefined) => (key && !key.startsWith('/') ? deleteStored('public', key) : Promise.resolve());

/**
 * Applies the UPI fields of a course or programme form to `target`. They decide where customers
 * send money, so only a super admin may change them, like the site's payment settings (docs/03 §3.2);
 * another admin's form is accepted only when it leaves them as they are.
 *
 * A QR picture belongs to one UPI ID: changing the ID drops the old picture unless a new one is
 * uploaded with it. Returns null when nothing changed; otherwise call `done` after saving the
 * record, or `undo` if saving failed.
 */
export async function applyItemPayment(req: Request, input: { upiId?: string; removeQrImage?: boolean }, target: Partial<ItemPayment> | { upiId?: string | null; qrImage?: string | null }) {
  const file = uploadedFile(req, 'qrImage');
  const from = target.upiId ?? '';
  const to = input.upiId ?? from;
  const oldQr = target.qrImage ?? '';
  const removeQr = Boolean(input.removeQrImage && oldQr);
  if (to === from && !file && !removeQr) return null;

  if (sessionAdmin(req).role !== 'superadmin') {
    throw forbidden('Only a super admin can change the UPI ID or QR code.');
  }
  if (file && !to) throw badRequest('Enter the UPI ID this QR code belongs to', { upiId: 'Enter the UPI ID this QR code belongs to' });

  const newQr = file ? await saveUpload('public', 'payments', file, 'qr') : to === from && !removeQr ? oldQr : '';
  target.upiId = to;
  target.qrImage = newQr;
  return {
    done: async (entity: string, id: Types.ObjectId, title: string) => {
      if (oldQr !== newQr) await deleteQr(oldQr);
      await audit(req, 'upi.change', entity, id, { title, from: from || '(site default)', to: to || '(site default)', qrImage: Boolean(newQr) });
    },
    undo: async () => {
      if (file) await deleteQr(newQr);
    },
  };
}
