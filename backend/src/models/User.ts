import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import type { SessionUser } from '../shared/types/auth';
import { LANGS } from '../shared/utils/i18n';

const userSchema = new Schema(
  {
    legacyId: { type: Number, unique: true, sparse: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, select: false },
    /** Temporary migration fields; authentication never reads them. Scrub with the security remediation command. */
    legacyPasswordHash: { type: String, select: false },
    legacyAlgo: { type: String, enum: ['md5', 'sha1', 'plain'], select: false },
    passwordResetTokenHash: { type: String, select: false, index: true },
    passwordResetExpires: { type: Date, select: false },
    /**
     * false until the owner of the address opens the link sent at sign-up. Missing on accounts from before
     * this check, which count as confirmed. No default, so that those records stay as they are.
     */
    emailConfirmed: { type: Boolean },
    emailTokenHash: { type: String, select: false },
    emailTokenExpires: { type: Date, select: false },
    emailTokenSentAt: { type: Date, select: false },
    isActive: { type: Boolean, default: true },
    /** The personal data was deleted (services/personalData.ts). The record stays for the payments that name it. */
    deletedAt: { type: Date },
    lastLoginAt: { type: Date },
    /** Language the customer last used the site in, for emails. Missing on accounts from the old site. */
    lang: { type: String, enum: LANGS },
  },
  { timestamps: true },
);

export type UserAttrs = InferSchemaType<typeof userSchema>;
export type UserDoc = HydratedDocument<UserAttrs>;
export const User = model('User', userSchema);

export function toSessionUser(user: Pick<UserDoc, 'id' | 'name' | 'email'>): SessionUser {
  return { id: user.id as string, name: user.name, email: user.email };
}
