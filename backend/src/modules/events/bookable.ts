import type { QueryFilter } from 'mongoose';
import { Event, type EventAttrs } from '../../models/Event';
import { startOfTodayInIndia } from '../../shared/utils/dates';

/** Published programmes that can still be booked: their start day is not over, or they have none. */
export const bookableEvents = (filter: QueryFilter<EventAttrs> = {}) =>
  Event.find({ ...filter, isPublished: true, $or: [{ startDate: null }, { startDate: { $gte: startOfTodayInIndia() } }] }).sort({ category: 1, sortOrder: 1, createdAt: 1 });
