import type { HomeVideos, VideoDetail, VideoLibrary } from '@shared/types/video';
import { api, unwrap } from './client';

export const videosApi = {
  home: () => unwrap<HomeVideos>(api.get('/videos', { params: { home: 1 } })),
  all: () => unwrap<VideoLibrary>(api.get('/videos')),
  get: (id: string) => unwrap<VideoDetail>(api.get(`/videos/${encodeURIComponent(id)}`)),
};
