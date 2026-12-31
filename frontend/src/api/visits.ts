import type { VisitorCount } from '@shared/types/catalog';
import { api } from './client';

export const visitsApi = {
  /** Tells the site that this browser is here; it is counted once. Answers with the number. */
  count: async () => (await api.post<{ data: VisitorCount }>('/visits')).data.data,
  get: async () => (await api.get<{ data: VisitorCount }>('/visits')).data.data,
};
