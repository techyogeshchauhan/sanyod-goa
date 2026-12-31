import { Router } from 'express';
import { GalleryPhoto } from '../../models/GalleryPhoto';
import { publicUrl } from '../../services/storage';
import type { GalleryPhoto as PublicPhoto } from '../../shared/types/gallery';
import { asyncHandler } from '../../utils/asyncHandler';

export const galleryRouter = Router();
export const galleryOrder = { sortOrder: 1, _id: 1 } as const;

export function publicPhoto(photo: InstanceType<typeof GalleryPhoto>): PublicPhoto {
  return {
    id: String(photo._id), image: publicUrl(photo.image) ?? '',
    captionHi: photo.captionHi, captionEn: photo.captionEn,
  };
}

galleryRouter.get('/', asyncHandler(async (_req, res) => {
  const photos = await GalleryPhoto.find({ isPublished: true }).sort(galleryOrder);
  res.json({ data: photos.map(publicPhoto) });
}));
