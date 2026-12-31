import { expect, it } from 'vitest';
import { duration, mobileDigits } from '@/utils/format';

it('shows no length for a video whose length is not known', () => {
  expect([null, undefined, 0, 65, 600].map(duration)).toEqual(['', '', '', '1:05', '10:00']);
});

it('keeps the ten digits of a typed or pasted mobile number', () => {
  expect(['98765 43210', '+91 98765-43210', '09876543210', '9876543210999', '91234'].map(mobileDigits)).toEqual(['9876543210', '9876543210', '9876543210', '9876543210', '91234']);
});
