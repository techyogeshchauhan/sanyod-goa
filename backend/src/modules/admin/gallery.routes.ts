import { Router } from 'express';
import { z } from '../../shared/schemas/zod';
import { idParamSchema, optionalInt } from '../../shared/schemas/admin';
import type { AdminGalleryPhoto } from '../../shared/types/gallery';
import { imageField, uploadedFile, uploadFields } from '../../middleware/upload';
import { validate } from '../../middleware/validate';
import { GalleryPhoto } from '../../models/GalleryPhoto';
import { deleteStored, saveUpload } from '../../services/storage';
import { asyncHandler } from '../../utils/asyncHandler';
import { badRequest, notFound } from '../../utils/errors';
import { audit } from './helpers';
import { galleryOrder, publicPhoto } from '../gallery/gallery.routes';

export const adminGalleryRouter = Router();
type Photo = InstanceType<typeof GalleryPhoto>;
const caption = (photo: Photo) => photo.captionEn || photo.captionHi;

function adminPhoto(photo: Photo): AdminGalleryPhoto {
  return { ...publicPhoto(photo), isPublished: photo.isPublished, sortOrder: photo.sortOrder };
}

// Mounted after requireAdmin and CSRF protection in the admin router.
adminGalleryRouter.get('/', asyncHandler(async (_req, res) => {
  const photos = await GalleryPhoto.find().sort(galleryOrder);
  res.json({ data: photos.map(adminPhoto) });
}));

const upload = uploadFields([imageField('image')]);
const body = z.object({
  captionHi: z.string().trim().max(200),
  captionEn: z.string().trim().max(200),
  sortOrder: optionalInt(0, 9999).transform((v) => v ?? 0),
  isPublished: z.enum(['true', 'false']).transform((v) => v === 'true'),
}).refine((v) => v.captionHi || v.captionEn, { message: 'Add a caption in Hindi or English.', path: ['captionHi'] });

adminGalleryRouter.post('/', upload, validate({ body }), asyncHandler(async (req, res) => {
  const file = uploadedFile(req, 'image');
  if (!file) throw badRequest('Please choose a photo.', { image: 'Please choose a photo.' });
  const image = await saveUpload('public', 'gallery', file, 'photo');
  const photo = new GalleryPhoto({ ...req.body, image });
  try {
    await photo.save();
  } catch (error) {
    await deleteStored('public', image);
    throw error;
  }
  await audit(req, 'gallery.create', 'GalleryPhoto', photo._id, { caption: caption(photo), isPublished: photo.isPublished });
  res.status(201).json({ data: adminPhoto(photo) });
}));

adminGalleryRouter.put('/:id', upload, validate({ params: idParamSchema, body }), asyncHandler(async (req, res) => {
  const file = uploadedFile(req, 'image');
  const image = file ? await saveUpload('public', 'gallery', file, 'photo') : undefined;
  const fields = image ? { ...req.body, image } : req.body;
  // Only remove the file this atomic update actually replaced.
  let previous;
  try {
    previous = await GalleryPhoto.findByIdAndUpdate(req.params.id, { $set: fields }, { returnDocument: 'before' });
    if (!previous) throw notFound('Photo not found');
  } catch (error) {
    await deleteStored('public', image);
    throw error;
  }
  if (image) await deleteStored('public', previous.image);
  previous.set(fields);
  await audit(req, 'gallery.update', 'GalleryPhoto', previous._id, { caption: caption(previous), isPublished: previous.isPublished });
  res.json({ data: adminPhoto(previous) });
}));

adminGalleryRouter.delete('/:id', validate({ params: idParamSchema }), asyncHandler(async (req, res) => {
  const photo = await GalleryPhoto.findByIdAndDelete(req.params.id);
  if (!photo) throw notFound('Photo not found');
  await deleteStored('public', photo.image);
  await audit(req, 'gallery.delete', 'GalleryPhoto', photo._id, { caption: caption(photo) });
  res.sendStatus(204);
}));
