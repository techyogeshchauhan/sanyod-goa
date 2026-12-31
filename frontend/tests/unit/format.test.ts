import { expect, it } from 'vitest';
import { duration, videoCountText } from '@/utils/format';

it('never advertises "0 videos"', () => {
  expect([0, 1, 16].map(videoCountText)).toEqual(['Videos coming soon', '1 video', '16 videos']);
});

it('shows no length for a video whose length is not known', () => {
  expect([null, undefined, 0, 65, 600].map(duration)).toEqual(['', '', '', '1:05', '10:00']);
});
