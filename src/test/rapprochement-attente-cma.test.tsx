import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { RapprochementAttenteCmaDialog } from "@/components/planning/RapprochementAttenteCmaDialog";

const h = vi.hoisted(() => ({ rpc: vi.fn(), reads: [] as [string, string][], fail: false }));
const fiches = [
  { id: "same-name", nom: "DUPONT", prenom: "Luc", email: "luc@example.test", type_apprenant: "VTC", created_at: "2026-12-01" },
  { id: "same-first", nom: "MARTIN", prenom: "Paul", email: "paul@example.test", type_apprenant: "TAXI", created_at: "2026-12-02" },
];
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  rpc: (...args: unknown[]) => h.rpc(...args),
  from: () => { const q = {
    select: () => q, is: () => q,
    in: () => Promise.resolve({ data: [], error: null }),
    ilike: (col: string, term: string) => { h.reads.push([col, term]); return {
      limit: () => Promise.resolve({ data: col === "nom" ? [fiches[0]] : [fiches[1]], error: h.fail ? { message: "offline" } : null }),
    }; },
  }; return q; },
} }));
beforeEach(() => { h.rpc.mockReset().mockResolvedValue({ error: null }); h.reads = []; h.fail = false; });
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