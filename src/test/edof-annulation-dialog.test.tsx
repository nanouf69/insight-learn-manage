import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnnulerValidationEdofButton } from "@/components/crm/apprenant-sections/AnnulerValidationEdofButton";

const mocks = vi.hoisted(() => ({
  isAdmin: true,
  from: vi.fn(),
  rpc: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "admin-fictif" }, loading: false }) }));
vi.mock("sonner", () => ({ toast: { success: mocks.success, error: mocks.error } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from, rpc: mocks.rpc } }));

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><AnnulerValidationEdofButton apprenantId="apprenant-fictif" /></QueryClientProvider>);
}

beforeEach(() => {
  mocks.isAdmin = true;
  mocks.rpc.mockResolvedValue({ data: { id: "annulation-fictive", mis_fin_formation: false, ancien_etat: true }, error: null });
  mocks.from.mockImplementation((table: string) => {
    if (table === "user_roles") {
      const chain = { select: () => chain, eq: () => chain, maybeSingle: async () => ({ data: mocks.isAdmin ? { role: "admin" } : null, error: null }) };
      return chain;
    }
    if (table === "edof_fin_formation") {
      const chain = {
        select: () => chain,
        eq: () => chain,
        order: () => chain,
        limit: async () => ({ data: [{ id: "annulation-fictive", mis_fin_formation: false, ancien_etat: true }], error: null }),
      };
      return chain;
    }
    throw new Error("Table non prévue : " + table);
  });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("dialogue d'annulation EDOF", () => {
  it("n'affiche aucun bouton à un non-administrateur", async () => {
    mocks.isAdmin = false;
    mount();
    await waitFor(() => expect(mocks.from).toHaveBeenCalledWith("user_roles"));
    expect(screen.queryByRole("button", { name: "Annuler la validation EDOF" })).toBeNull();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("exige confirmation et motif, puis vérifie la relecture avant le succès", async () => {
    mount();
    const trigger = await screen.findByRole("button", { name: "Annuler la validation EDOF" });
    fireEvent.click(trigger);
    const action = screen.getByRole("button", { name: "Confirmer l'annulation CRM" });
    expect(action).toBeDisabled();
    fireEvent.click(screen.getByLabelText(/La fin de formation n'a pas été déclarée/));
    expect(action).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Motif de l'annulation/), { target: { value: "Statut CRM saisi par erreur" } });
    expect(action).toBeEnabled();
    fireEvent.click(action);
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith("annuler_validation_edof", {
      _apprenant_id: "apprenant-fictif",
      _motif: "Statut CRM saisi par erreur",
      _confirmation_portail: "jamais_declaree",
    }));
    await waitFor(() => expect(mocks.success).toHaveBeenCalled());
    expect(mocks.error).not.toHaveBeenCalled();
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
  });

  it("n'annonce aucun succès si la relecture ne confirme pas l'annulation", async () => {
    mocks.from.mockImplementation((table: string) => {
      if (table === "user_roles") {
        const chain = { select: () => chain, eq: () => chain, maybeSingle: async () => ({ data: { role: "admin" }, error: null }) };
        return chain;
      }
      const chain = { select: () => chain, eq: () => chain, order: () => chain, limit: async () => ({ data: [{ id: "autre", mis_fin_formation: true, ancien_etat: null }], error: null }) };
      return chain;
    });
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "Annuler la validation EDOF" }));
    fireEvent.click(screen.getByLabelText(/a été annulée sur le portail EDOF/));
    fireEvent.change(screen.getByLabelText(/Motif de l'annulation/), { target: { value: "Annulation déjà effectuée sur EDOF" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirmer l'annulation CRM" }));
    await waitFor(() => expect(mocks.error).toHaveBeenCalled());
    expect(mocks.success).not.toHaveBeenCalled();
  });
});
