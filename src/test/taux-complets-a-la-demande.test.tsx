// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({ calcul: vi.fn(async (a: any) => ({ ...a, tauxJalons: 100, tauxTotal: 100, complet: true, erreur: false })) }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "admin-fictif" } }) }));
vi.mock("@/components/examens/EdofValideBadge", () => ({ useEdofValides: () => ({ data: new Set(), isError: false }) }));
vi.mock("@/lib/supabase/fetch-all-rows", () => ({ fetchAllRows: async () => [] }));
vi.mock("@/lib/apprenantsTauxComplets", () => ({ apprenantsCompletsVisibles: (r: any[]) => r.filter((x) => x.complet), chargerTauxCompletApprenant: h.calcul }));
vi.mock("@/integrations/supabase/client", () => {
  const q: any = { select: () => q, is: () => q, gte: () => q, order: () => q, then: (r: any) => r({ data: [{ id: "a", prenom: "Eleve", nom: "Fictif" }], error: null }) };
  return { supabase: { from: () => q } };
});
import { ApprenantsTauxComplets } from "@/components/dashboard/ApprenantsTauxComplets";

describe("Formations à 100 %", () => {
  it("aucun calcul à l'ouverture du tableau de bord ; calcul au clic", async () => {
    render(<QueryClientProvider client={new QueryClient()}><ApprenantsTauxComplets onNavigateToApprenant={() => {}} /></QueryClientProvider>);
    await new Promise((r) => setTimeout(r, 50));
    expect(h.calcul).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Calculer la liste" }));
    await waitFor(() => expect(screen.getByText("Eleve Fictif")).toBeTruthy());
    expect(h.calcul).toHaveBeenCalledTimes(1);
  });
});
