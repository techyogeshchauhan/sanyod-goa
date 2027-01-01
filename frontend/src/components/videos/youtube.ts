/** The part of YouTube's IFrame Player API that this site uses: https://developers.google.com/youtube/iframe_api_reference */
export interface YouTubePlayer {
  playVideo(): void;
  pauseVideo(): void;
  /** Also stops loading the video. */
  stopVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  loadVideoById(id: string): void;
  mute(): void;
  unMute(): void;
  setVolume(percent: number): void;
  setPlaybackRate(rate: number): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  getVideoLoadedFraction(): number;
  getIframe(): HTMLIFrameElement;
  destroy(): void;
}

interface Options {
  host: string;
  videoId: string;
  playerVars: Record<string, string | number>;
  events: {
    onReady: () => void;
    onStateChange: (e: { data: number }) => void;
    onError: (e: { data: number }) => void;
    onAutoplayBlocked: () => void;
  };
}
interface YouTubeApi {
  Player: new (element: HTMLElement, options: Options) => YouTubePlayer;
}

declare global {
  interface Window {
    YT?: Partial<YouTubeApi>;
    onYouTubeIframeAPIReady?: () => void;
  }
}

/** Without cookies until the visitor plays something. */
export const PLAYER_HOST = 'https://www.youtube-nocookie.com';
const SCRIPT = 'https://www.youtube.com/iframe_api';
const PATIENCE_MS = 8000;
let loading: Promise<YouTubeApi> | null = null;

/** Loads YouTube's player script, once: when a visitor comes near the videos, or opens the first one. */
export function loadYouTube(): Promise<YouTubeApi> {
  if (window.YT?.Player) return Promise.resolve(window.YT as YouTubeApi);
  loading ??= new Promise<YouTubeApi>((resolve, reject) => {
    const script = document.createElement('script');
    const fail = () => {
      window.clearTimeout(timer);
      script.remove();
      loading = null; // the next video tries again
      reject(new Error('The YouTube player could not be loaded'));
    };
    const timer = window.setTimeout(fail, PATIENCE_MS);
    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timer);
      resolve(window.YT as YouTubeApi);
    };
    // The player itself comes from there. The connection is made while the script loads.
    document.head.append(Object.assign(document.createElement('link'), { rel: 'preconnect', href: PLAYER_HOST }));
    script.src = SCRIPT;
    script.onerror = fail;
    document.head.append(script);
  });
  return loading;
}

/** A plain YouTube frame with its own controls, for when the script does not load. */
export const plainPlayer = (id: string) => `${PLAYER_HOST}/embed/${id}?autoplay=1&rel=0&playsinline=1`;
