import { DOSHAS } from '@shared/constants';
import type { Nature } from '@shared/types/course';

/** The client's drawings. A dosha has a second, upright one for the temple niche. */
const FOLDER = '/images/personality';
export const isDosha = (nature: Nature) => (DOSHAS as readonly Nature[]).includes(nature);
export const cardPicture = (nature: Nature) => `${FOLDER}/${nature}.webp`;
export const nichePicture = (nature: Nature) => (isDosha(nature) ? `${FOLDER}/${nature}-top.webp` : cardPicture(nature));
