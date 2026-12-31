import { createApiClient } from '@famos/api-client';
import type { paths } from './api.gen.d.ts';

export const api = createApiClient<paths>();
