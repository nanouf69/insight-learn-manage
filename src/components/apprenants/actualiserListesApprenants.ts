import type { QueryClient } from '@tanstack/react-query';

/** Only after a confirmed insert; no write or mail, no recurring refresh. */
export function actualiserListesApprenants(client: QueryClient) {
  for (const key of ['apprenants-crm', 'apprenants', 'apprenants-examen']) {
    void client.invalidateQueries({ queryKey: [key] });
  }
}