import { Schema, model } from 'mongoose';

const gallerySchema = new Schema({
  image: { type: String, required: true },
  captionHi: { type: String, default: '' },
  captionEn: { type: String, default: '' },
  sortOrder: { type: Number, default: 0 },
  isPublished: { type: Boolean, default: false },
}, { timestamps: true });

gallerySchema.index({ isPublished: 1, sortOrder: 1, _id: 1 });
export const GalleryPhoto = model('GalleryPhoto', gallerySchema);
