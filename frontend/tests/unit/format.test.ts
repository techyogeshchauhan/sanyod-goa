import { expect, it } from 'vitest';
import { videoCountText } from '@/utils/format';

it('never advertises "0 videos"', () => {
  expect([0, 1, 16].map(videoCountText)).toEqual(['Videos coming soon', '1 video', '16 videos']);
});
