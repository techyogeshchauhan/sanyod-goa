import { Schema, model } from 'mongoose';

/** Visitors of one day in India. Only counts: nothing here (or anywhere else) says who visited. */
const visitDaySchema = new Schema(
  {
    /** "2026-12-31" */
    _id: { type: String, required: true, match: /^\d{4}-\d\d-\d\d$/ },
    /** Browsers that opened the site that day. */
    visitors: { type: Number, default: 0, min: 0 },
    /** Of these, the ones that came for the first time. */
    newVisitors: { type: Number, default: 0, min: 0 },
  },
  { versionKey: false },
);

export const VisitDay = model('VisitDay', visitDaySchema);
