export interface GalleryPhoto {
  id: string;
  image: string;
  captionHi: string;
  captionEn: string;
}

export interface AdminGalleryPhoto extends GalleryPhoto {
  sortOrder: number;
  isPublished: boolean;
}
