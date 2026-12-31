import { Router } from 'express';
import { validate } from '../../middleware/validate';
import { Book } from '../../models/Book';
import { Course } from '../../models/Course';
import { Entitlement, type EntitlementDoc } from '../../models/Entitlement';
import { User } from '../../models/User';
import { ACCESS_ENDING_DAYS } from '../../shared/constants';
import { accessQuerySchema, idParamSchema, updateAccessSchema, type AccessQuery } from '../../shared/schemas/admin';
import type { AdminAccess } from '../../shared/types/admin';
import { endOfDayInIndia, indiaDay } from '../../shared/utils/dates';
import { MANUAL_GRANT } from '../../services/kpis';
import { asyncHandler } from '../../utils/asyncHandler';
import { badRequest, notFound } from '../../utils/errors';
import { audit, iso, paged, searchFilter, skip } from './helpers';
import { itemRef, userRef } from './sales.routes';

/** Who can open which course or book PDF. Giving and removing access: people.routes.ts. */
export const accessRouter = Router();

function toAdminAccess(g: EntitlementDoc): AdminAccess {
  const payment = g.payment as unknown as { upiTransactionId?: string } | null;
  return {
    id: String(g._id),
    user: userRef(g.user),
    itemType: g.itemType,
    itemTitle: itemRef(g.item).title,
    isGift: MANUAL_GRANT.test(payment?.upiTransactionId ?? ''),
    grantedAt: iso(g.grantedAt) ?? '',
    expiresAt: iso(g.expiresAt),
  };
}

const PARTS: [string, string][] = [
  ['user', 'name email'],
  ['item', 'title'],
  ['payment', 'upiTransactionId'],
];

accessRouter.get(
  '/entitlements',
  validate({ query: accessQuerySchema }),
  asyncHandler(async (req, res) => {
    const q = req.query as unknown as AccessQuery;
    const now = new Date();
    const and: Record<string, unknown>[] = [];
    if (q.itemType) and.push({ itemType: q.itemType });
    if (q.status === 'active') and.push({ $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] });
    if (q.status === 'ending') and.push({ expiresAt: { $gt: now, $lte: new Date(now.getTime() + ACCESS_ENDING_DAYS * 86_400_000) } });
    if (q.status === 'ended') and.push({ expiresAt: { $ne: null, $lte: now } });
    if (q.q) {
      const titled = searchFilter(q.q, ['title', 'i18n.hi.title']);
      const [users, books, courses] = await Promise.all([
        User.find(searchFilter(q.q, ['name', 'email']), '_id').limit(200),
        Book.find(titled, '_id').limit(200),
        Course.find(titled, '_id').limit(200),
      ]);
      and.push({ $or: [{ user: { $in: users.map((u) => u._id) } }, { item: { $in: [...books, ...courses].map((d) => d._id) } }] });
    }
    const filter = and.length ? { $and: and } : {};
    // What ends next comes first where the end matters; otherwise the newest.
    const sort: Record<string, 1 | -1> = q.status === 'ending' ? { expiresAt: 1 } : q.status === 'ended' ? { expiresAt: -1 } : { grantedAt: -1 };
    const query = Entitlement.find(filter).sort({ ...sort, _id: 1 }).skip(skip(q)).limit(q.pageSize);
    for (const [path, fields] of PARTS) query.populate(path, fields);
    const [items, total] = await Promise.all([query, Entitlement.countDocuments(filter)]);
    res.json(paged(items.map(toAdminAccess), total, q));
  }),
);

accessRouter.patch(
  '/entitlements/:id',
  validate({ params: idParamSchema, body: updateAccessSchema }),
  asyncHandler(async (req, res) => {
    const { lastDay } = req.body as { lastDay: string | null };
    if (lastDay && lastDay < indiaDay()) {
      const message = 'Choose today or a later day. To end the access now, remove it.';
      throw badRequest(message, { lastDay: message });
    }
    const grant = await Entitlement.findById(req.params.id);
    if (!grant) throw notFound('Access record not found');
    const from = iso(grant.expiresAt);
    grant.expiresAt = lastDay ? endOfDayInIndia(lastDay) : null;
    await grant.save();
    await audit(req, 'entitlement.extend', 'Entitlement', grant._id, { user: String(grant.user), item: String(grant.item), from, to: iso(grant.expiresAt) });
    for (const [path, fields] of PARTS) await grant.populate(path, fields);
    res.json({ data: toAdminAccess(grant) });
  }),
);
