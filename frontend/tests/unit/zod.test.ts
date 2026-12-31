import { expect, it } from 'vitest';
import '@shared/schemas/auth';
import { z } from '@shared/schemas/zod';

it('checks forms without building code from text, which the security policy of the website forbids', () => {
  expect(z.config().jitless).toBe(true);
});
