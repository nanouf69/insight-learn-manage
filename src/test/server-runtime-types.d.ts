/** Types for server adapters imported only by isolated tests; not shipped in the app. */
declare module 'npm:@supabase/supabase-js@2' {
  export type { SupabaseClient } from '@supabase/supabase-js';
}
declare const Deno: { env: { get(name: string): string | undefined } };
