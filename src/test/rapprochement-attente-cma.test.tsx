import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { RapprochementAttenteCmaDialog } from "@/components/planning/RapprochementAttenteCmaDialog";

const h = vi.hoisted(() => ({ rpc: vi.fn(), reads: [] as [string, string][], fail: false, mismatch: false, revision: 0 }));
const fiches = [
  { id: "same-name", nom: "DUPONT", prenom: "Luc", email: "luc@example.test", type_apprenant: "VTC", created_at: "2026-12-01" },
  { id: "same-first", nom: "MARTIN", prenom: "Paul", email: "paul@example.test", type_apprenant: "TAXI", created_at: "2026-12-02" },
];
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  rpc: (...args: unknown[]) => h.rpc(...args),
  from: (table: string) => { const q = {
    select: () => q, is: () => q,
    eq: () => q,
    order: () => Promise.resolve({ data: [], error: null }),
    single: () => Promise.resolve({ data: { id: 'line', apprenant_id: h.mismatch ? 'other' : 'same-first', revision: h.revision }, error: null }),
    in: () => Promise.resolve({ data: table === 'apprenants' ? [fiches[0]] : [], error: null }),
    ilike: (col: string, term: string) => { h.reads.push([col, term]); return {
      limit: () => Promise.resolve({ data: col === "nom" ? [fiches[0]] : [fiches[1]], error: h.fail ? { message: "offline" } : null }),
    }; },
  }; return q; },
} }));
beforeEach(() => { h.rpc.mockReset().mockResolvedValue({ data: 'line', error: null }); h.reads = []; h.fail = false; h.mismatch = false; h.revision = 0; });
afterEach(cleanup);
function ouvrir() {
  const onDone = vi.fn();
  render(<QueryClientProvider client={new QueryClient()}><RapprochementAttenteCmaDialog
    attente={{ id: "pending", nom: "DUPONT", prenom: "Paul", candidatsIds: [], raison: null }}
    onClose={() => undefined} onDone={onDone} /></QueryClientProvider>);
  return onDone;
}
it("propose même nom OU même prénom sans rattachement automatique", async () => {
  ouvrir();
  await waitFor(() => expect(screen.getAllByRole("radio")).toHaveLength(2));
  expect(h.reads).toContainEqual(["nom", "%DUPONT%"]);
  expect(h.reads).toContainEqual(["prenom", "%Paul%"]);
  expect(screen.getAllByRole("radio").every((r) => !(r as HTMLInputElement).checked)).toBe(true);
  expect(h.rpc).not.toHaveBeenCalled();
});
it("rattache uniquement l'identifiant choisi explicitement parmi les homonymes", async () => {
  const done = ouvrir();
  await waitFor(() => expect(screen.getAllByRole("radio")).toHaveLength(2));
  fireEvent.click(screen.getAllByRole("radio")[1]);
  fireEvent.click(screen.getByRole("button", { name: "Rattacher à cette fiche" }));
  await waitFor(() => expect(done).toHaveBeenCalledTimes(1));
  expect(h.rpc).toHaveBeenCalledExactlyOnceWith("rattacher_attente_cma", { p_attente: "pending", p_apprenant: "same-first" });
});
it("recherche les deux champs et annule un choix précédent", async () => {
  ouvrir();
  await waitFor(() => expect(screen.getAllByRole("radio")).toHaveLength(2));
  fireEvent.click(screen.getAllByRole("radio")[0]);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Martin" } });
  await waitFor(() => expect(h.reads).toContainEqual(["prenom", "%Martin%"]));
  expect(h.reads).toContainEqual(["nom", "%Martin%"]);
  expect(screen.getByRole("button", { name: "Rattacher à cette fiche" })).toBeDisabled();
  expect(h.rpc).not.toHaveBeenCalled();
});
it("refuse un rapprochement si la lecture échoue", async () => {
  h.fail = true; ouvrir();
  await screen.findByRole("alert");
  expect(screen.queryAllByRole("radio")).toHaveLength(0);
  expect(screen.getByRole("button", { name: "Rattacher à cette fiche" })).toBeDisabled();
  expect(h.rpc).not.toHaveBeenCalled();
});

function ouvrirLie() {
  const onDone = vi.fn();
  render(<QueryClientProvider client={new QueryClient()}><RapprochementAttenteCmaDialog
    attente={{ id: 'line', ligneId: 'line', actuelId: 'same-name', revision: 0, nom: 'DUPONT', prenom: 'Paul', candidatsIds: ['same-name'], raison: null, date: '2026-12-21', heure: '10:15' }}
    onClose={() => undefined} onDone={onDone} /></QueryClientProvider>);
  return onDone;
}
it('une ligne déjà liée exige confirmation explicite avec ancien/nouveau identifiants', async () => {
  h.revision = 1;
  const done = ouvrirLie();
  await waitFor(() => expect(screen.getAllByRole('radio')).toHaveLength(2));
  expect(screen.getAllByRole('radio')[0]).toBeDisabled();
  fireEvent.click(screen.getAllByRole('radio')[1]);
  fireEvent.click(screen.getByRole('button', { name: 'Vérifier ce rapprochement' }));
  expect(h.rpc).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Confirmer le changement de fiche' }));
  await waitFor(() => expect(done).toHaveBeenCalledTimes(1));
  expect(h.rpc).toHaveBeenCalledWith('cma_corriger_rattachement', { p_ligne: 'line', p_ancien: 'same-name', p_revision: 0, p_apprenant: 'same-first', p_operation: expect.any(String) });
});
it('une lecture différente ne confirme jamais le rapprochement', async () => {
  h.mismatch = true;
  const done = ouvrir();
  await waitFor(() => expect(screen.getAllByRole('radio')).toHaveLength(2));
  fireEvent.click(screen.getAllByRole('radio')[1]);
  fireEvent.click(screen.getByRole('button', { name: 'Rattacher à cette fiche' }));
  await waitFor(() => expect(h.rpc).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Rattacher à cette fiche' })).not.toBeDisabled());
  expect(done).not.toHaveBeenCalled();
});
it('un double clic de confirmation ne produit qu’une opération', async () => {
  h.revision = 1;
  ouvrirLie();
  await waitFor(() => expect(screen.getAllByRole('radio')).toHaveLength(2));
  fireEvent.click(screen.getAllByRole('radio')[1]);
  fireEvent.click(screen.getByRole('button', { name: 'Vérifier ce rapprochement' }));
  const b = screen.getByRole('button', { name: 'Confirmer le changement de fiche' });
  fireEvent.click(b); fireEvent.click(b);
  await waitFor(() => expect(h.rpc).toHaveBeenCalledTimes(1));
});