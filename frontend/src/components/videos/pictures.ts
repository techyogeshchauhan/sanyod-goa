import type { VideoSummary } from '@shared/types/video';

// Pictures come straight from YouTube, in the smallest size that looks sharp.
const picture = (id: string, file: string) => `https://i.ytimg.com/vi_webp/${id}/${file}.webp`;

/** 320 × 180, about 12 KB. */
export const smallPicture = (id: string) => picture(id, 'mqdefault');

/** A card in the library: about 300 px wide, sharp on a fine screen. */
export const cardPicture = (v: Pick<VideoSummary, 'id' | 'hd'>) => ({
  src: smallPicture(v.id),
  srcSet: `${smallPicture(v.id)} 320w, ${v.hd ? `${picture(v.id, 'sddefault')} 640w` : `${picture(v.id, 'hqdefault')} 480w`}`,
});

/** Upright, for a Short. YouTube has it in one size only, about 110 KB. */
export const uprightPicture = (id: string) => picture(id, 'oardefault');

/** For the front of the ring and the player. Videos without an HD picture have one of 480 × 360 with black bars, which the frame cuts off. */
export const largePicture = (v: Pick<VideoSummary, 'id' | 'hd'>): { src: string; srcSet?: string } =>
  v.hd ? { src: picture(v.id, 'sddefault'), srcSet: `${picture(v.id, 'sddefault')} 640w, ${picture(v.id, 'maxresdefault')} 1280w` } : { src: picture(v.id, 'hqdefault') };
