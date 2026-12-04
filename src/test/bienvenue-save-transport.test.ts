// @vitest-environment node
import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { erreurObligationArchive } from '@/lib/bienvenueObligationElearning';

async function run(existing: any, readError: any = null, changed = false) {
  let handler: (req: Request) => Promise<Response> = async () => new Response('', { status: 500 });
  const writes: unknown[] = [];
  const client = { from: (table: string) => {
    let updating = false;
    const chain: any = {
      select: () => chain, eq: () => chain,
      maybeSingle: async () => table === 'apprenants' ? { data: { id: 'fictif', type_apprenant: 'vtc-e' } } : updating ? { data: changed ? null : { id: 'document', donnees: {} }, error: null } : { data: existing, error: readError },
      update: (value: unknown) => { writes.push(value); updating = true; return chain; },
      insert: async (value: unknown) => { writes.push(value); return { error: null }; },
      ilike: () => chain, gte: () => chain, limit: async () => ({ data: [{}] }),
    };
    return chain;
  } };
  const source = readFileSync('supabase/functions/save-public-form/index.ts', 'utf8').replace(/^import .*;\n/gm, '');
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText;
  runInNewContext(js, { Deno: { env: { get: () => 'fictif' }, serve: (fn: typeof handler) => { handler = fn; } }, createClient: () => client, erreurObligationArchive: (_d: unknown, _x: unknown) => (void erreurObligationArchive, null) /* transport only; rules tested in bienvenue-controle-serveur-cases */, Request, Response, URL, Date, console });
  const response = await handler(new Request('https://fictif.invalid', { method: 'POST', body: JSON.stringify({ apprenantId: 'fictif', typeDocument: 'dossier-bienvenue', titre: 'Dossier', donnees: { signature: 'data:image/png;base64,fictif', date_completion: '2026-12-04T09:51:00Z' } }) }));
  return { response, writes };
}

it('refuse de remplacer un dossier déjà signé sans aucune écriture', async () => {
  const existing = { id: 'document', donnees: { signature: 'data:image/png;base64,original', date_completion: '2026-10-01T08:00:00Z' } };
  const avant = JSON.stringify(existing);
  const { response, writes } = await run(existing);
  expect(response.status).toBe(409);
  expect(writes).toEqual([]);
  expect(JSON.stringify(existing)).toBe(avant);
});

it('refuse la lecture ambiguë plutôt que créer un doublon', async () => {
  const { response, writes } = await run(null, { message: 'plusieurs dossiers' });
  expect(response.status).toBe(409);
  expect(writes).toEqual([]);
});

it('ne confirme pas une sauvegarde si le dossier a changé entre lecture et écriture', async () => {
  const { response } = await run({ id: 'document', donnees: {} }, null, true);
  expect(response.status).toBe(409);
  expect(await response.json()).not.toHaveProperty('success', true);
});