import { Router } from 'express';
import { requireSuperAdmin } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { countOldData, deleteOldData, deletePersonalData, findPersonalData } from '../../services/personalData';
import { personalDataSchema } from '../../shared/schemas/admin';
import { asyncHandler } from '../../utils/asyncHandler';
import { audit } from './helpers';

/** Deleting personal data, on request and after its time (D-47). Only for super admins: it cannot be undone. */
export const personalDataRouter = Router();
personalDataRouter.use(requireSuperAdmin);

const emailOf = (body: unknown) => (body as { email: string }).email;

// POST, although it changes nothing: the address must not be part of a web address, which servers write down.
personalDataRouter.post('/find', validate({ body: personalDataSchema }), asyncHandler(async (req, res) => {
  res.json({ data: await findPersonalData(emailOf(req.body)) });
}));

personalDataRouter.post('/delete', validate({ body: personalDataSchema }), asyncHandler(async (req, res) => {
  const data = await deletePersonalData(emailOf(req.body));
  // Without the address: the log must not keep what was just deleted.
  await audit(req, 'personal-data.delete', 'User', data.account?.id, { ...data.removes, kept: data.keeps });
  res.json({ data });
}));

personalDataRouter.get('/old', asyncHandler(async (_req, res) => {
  res.json({ data: await countOldData() });
}));

personalDataRouter.post('/old/delete', asyncHandler(async (req, res) => {
  const data = await deleteOldData();
  await audit(req, 'personal-data.delete-old', 'User', undefined, { ...data });
  res.json({ data });
}));
