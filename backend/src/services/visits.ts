import { isTest } from '../config/env';
import { getSettingsCached } from '../models/Settings';
import { VisitDay } from '../models/VisitDay';
import type { VisitorDay } from '../shared/types/admin';
import type { VisitorCount } from '../shared/types/catalog';
import { indiaDay } from '../shared/utils/dates';

const DAY_MS = 86_400_000;
/** Every open page asks once a minute, so the sum is only worked out again after this time. */
const SUM_TTL_MS = 15_000;

interface Sum {
  newVisitors: number;
  firstDay: string | null;
}
let latest: { sum: Sum; at: number } | null = null;

async function visitSum(fresh: boolean): Promise<Sum> {
  if (!fresh && !isTest && latest && Date.now() - latest.at < SUM_TTL_MS) return latest.sum;
  const [row] = await VisitDay.aggregate<Sum>([{ $group: { _id: null, newVisitors: { $sum: '$newVisitors' }, firstDay: { $min: '$_id' } } }]);
  const sum = { newVisitors: row?.newVisitors ?? 0, firstDay: row?.firstDay ?? null };
  latest = { sum, at: Date.now() };
  return sum;
}

/** Everyone who has opened the site, each browser once. `fresh`: include the visit counted just now. */
export async function visitorCount(fresh = false): Promise<VisitorCount> {
  const [sum, settings] = await Promise.all([visitSum(fresh), getSettingsCached()]);
  const before = settings.visitorsBefore ?? 0;
  return { total: before + sum.newVisitors, since: before ? null : sum.firstDay };
}

/** Counts a browser for today. `isNew`: it has never been here before. */
export async function countVisit(isNew: boolean): Promise<void> {
  await VisitDay.updateOne({ _id: indiaDay() }, { $inc: { visitors: 1, newVisitors: isNew ? 1 : 0 } }, { upsert: true });
}

/** The last `days` days, oldest first; days without visitors are included with 0. */
export async function visitHistory(days: number): Promise<VisitorDay[]> {
  const list = Array.from({ length: days }, (_, i) => indiaDay(new Date(Date.now() - (days - 1 - i) * DAY_MS)));
  const saved = new Map((await VisitDay.find({ _id: { $gte: list[0] } }).lean()).map((d) => [d._id, d]));
  return list.map((day) => ({ day, visitors: saved.get(day)?.visitors ?? 0, newVisitors: saved.get(day)?.newVisitors ?? 0 }));
}
