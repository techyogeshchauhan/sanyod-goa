import multer from 'multer';
import type { Request, RequestHandler } from 'express';
import { env } from '../config/env';
import { badRequest } from '../utils/errors';

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
export const PDF_TYPES = ['application/pdf'];
export const CV_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

export const AUDIO_TYPES = ['audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/x-m4a'];

const MB = 1024 * 1024;

const startsWith = (hex: string) => (file: Buffer) => file.subarray(0, hex.length / 2).toString('hex') === hex;
/** Starts with an ID3 tag, or at once with sound (11 set bits). */
const isMp3 = (file: Buffer) => file.toString('latin1', 0, 3) === 'ID3' || (file[0] === 0xff && ((file[1] ?? 0) & 0xe0) === 0xe0);
const isM4a = (file: Buffer) => file.toString('latin1', 4, 8) === 'ftyp';
/** How files of each type begin. The type sent by the browser is only a claim. */
const SIGNATURES: Record<string, (file: Buffer) => boolean> = {
  'image/jpeg': startsWith('ffd8ff'),
  'image/png': startsWith('89504e470d0a1a0a'),
  'image/gif': (file) => /^GIF8[79]a/.test(file.toString('latin1', 0, 6)),
  'image/webp': (file) => /^RIFF[^]{4}WEBP/.test(file.toString('latin1', 0, 12)),
  // Some programs write a few bytes before the header.
  'application/pdf': (file) => file.subarray(0, 1024).includes('%PDF-'),
  'application/msword': startsWith('d0cf11e0a1b11ae1'),
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': startsWith('504b0304'),
  'audio/mpeg': isMp3,
  'audio/mp3': isMp3,
  'audio/mp4': isM4a,
  'audio/x-m4a': isM4a,
};

interface FieldRule {
  name: string;
  types: string[];
  /** For the error message: "Please upload a …". */
  label: string;
  maxMb: number;
}

/**
 * Multipart parser that keeps files in memory (they are small) and checks each field's
 * type (by content) and size. Files are written to storage by the route, after validation succeeds.
 */
export function uploadFields(rules: FieldRule[]): RequestHandler {
  const byName = new Map(rules.map((r) => [r.name, r]));
  const parser = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: Math.max(...rules.map((r) => r.maxMb)) * MB, files: rules.length, fields: 40 },
    fileFilter: (_req, file, cb) => {
      const rule = byName.get(file.fieldname);
      if (!rule) return cb(badRequest(`Unexpected file field "${file.fieldname}"`));
      if (!rule.types.includes(file.mimetype)) {
        const message = `Please upload a ${rule.label}`;
        return cb(badRequest(message, { [file.fieldname]: message }));
      }
      cb(null, true);
    },
  }).fields(rules.map((r) => ({ name: r.name, maxCount: 1 })));

  return (req, res, next) => {
    parser(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError) {
        const field = err.field ?? 'file';
        const message =
          err.code === 'LIMIT_FILE_SIZE'
            ? `File is too large (max ${byName.get(field)?.maxMb ?? env.MAX_IMAGE_UPLOAD_MB} MB)`
            : 'Invalid file upload';
        return next(badRequest(message, { [field]: message }));
      }
      if (err) return next(err);
      // Per-field size limits (multer only has one global limit), and the real type of each file.
      const files = (req.files ?? {}) as Record<string, Express.Multer.File[]>;
      for (const [name, list] of Object.entries(files)) {
        const rule = byName.get(name);
        const file = list[0];
        if (rule && file && file.size > rule.maxMb * MB) {
          const message = `File is too large (max ${rule.maxMb} MB)`;
          return next(badRequest(message, { [name]: message }));
        }
        if (rule && file) {
          const type = rule.types.find((t) => SIGNATURES[t]?.(file.buffer));
          if (!type) {
            const message = `This file is not a ${rule.label}. Please choose another one.`;
            return next(badRequest(message, { [name]: message }));
          }
          file.mimetype = type; // a JPG called .png is fine; it is saved as what it is
        }
      }
      next();
    });
  };
}

/** The single uploaded file of a field, if any. */
export function uploadedFile(req: Request, field: string): Express.Multer.File | undefined {
  const files = (req.files ?? {}) as Record<string, Express.Multer.File[]>;
  return files[field]?.[0];
}

export const imageField = (name: string): FieldRule => ({ name, types: IMAGE_TYPES, label: 'JPG, PNG, GIF or WEBP image', maxMb: env.MAX_IMAGE_UPLOAD_MB });
export const pdfField = (name: string): FieldRule => ({ name, types: PDF_TYPES, label: 'PDF file', maxMb: env.MAX_PDF_UPLOAD_MB });
export const cvField = (name: string): FieldRule => ({ name, types: CV_TYPES, label: 'PDF or Word file', maxMb: env.MAX_PDF_UPLOAD_MB });
export const audioField = (name: string): FieldRule => ({ name, types: AUDIO_TYPES, label: 'MP3 or M4A file', maxMb: env.MAX_PDF_UPLOAD_MB });
