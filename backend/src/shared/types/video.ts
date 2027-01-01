// Videos and Shorts of Maharaj Ji's YouTube channel.
import type { CHANNEL_VIDEO_KINDS, CHANNEL_VIDEO_STATUSES, VIDEO_SUBJECTS } from '../constants';
import type { Translated } from '../utils/i18n';

export type ChannelVideoKind = (typeof CHANNEL_VIDEO_KINDS)[number];
export type ChannelVideoStatus = (typeof CHANNEL_VIDEO_STATUSES)[number];
export type VideoSubject = (typeof VIDEO_SUBJECTS)[number];

export interface VideoSummary extends Translated {
  /** The ID on YouTube, also the address on the site: /videos/<id>. */
  id: string;
  kind: ChannelVideoKind;
  title: string;
  /** Empty: none chosen yet. */
  subject: VideoSubject | '';
  /** Place in a series: number of the class, chapter or Gita verse. */
  part: number | null;
  /** null for a recorded live stream without a known length. */
  durationSec: number | null;
  publishedAt: string;
  /** YouTube has a large picture of it (1280 × 720). */
  hd: boolean;
}

export interface VideoDetail extends VideoSummary {
  /** A few sentences from YouTube, mostly in Hindi. Often empty. */
  description: string;
  /** What to watch next: the same subject first, series in their order. */
  next: VideoSummary[];
}

/** The home page: the ring in its order, and a row of Shorts. */
export interface HomeVideos {
  ring: VideoSummary[];
  shorts: VideoSummary[];
}

/** Everything on the site: long videos newest first; the Gita series in verse order, then the other Shorts. */
export interface VideoLibrary {
  videos: VideoSummary[];
  shorts: VideoSummary[];
}

export interface AdminChannelVideo extends Translated {
  id: string;
  youtubeId: string;
  kind: ChannelVideoKind;
  title: string;
  /** Title on YouTube. */
  sourceTitle: string;
  subject: VideoSubject | '';
  part: number | null;
  ringPosition: number | null;
  status: ChannelVideoStatus;
  /** false: deleted, private or not allowed on other websites. */
  isAvailable: boolean;
  durationSec: number | null;
  publishedAt: string;
  hd: boolean;
}

export interface ChannelState {
  /** A key of the YouTube Data API is set up on the server. */
  hasKey: boolean;
  lastCheckAt: string | null;
  /** Why the latest check failed; null after a successful one. */
  lastError: string | null;
  unavailable: number;
}

export interface ChannelSyncResult {
  /** New videos that wait for an admin. */
  added: number;
  /** No longer available on YouTube. */
  lost: number;
  total: number;
}
