import React from "react";
import { render, screen, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SessionsTab } from "@/components/crm/apprenant-sections/SessionsTab";

const fixture = vi.hoisted(() => ({ dossiers: vi.fn(), from: vi.fn(), failed: false, calls: [] as string[] }));
vi.mock("@/lib/inscriptionsMultiples", () => ({ lireDossiersPersonne: fixture.dossiers }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: fixture.from } }));
beforeEach(() => {
  fixture.failed = false;
  fixture.calls = [];
  fixture.dossiers.mockResolvedValue([{ id: "root" }, { id: "child" }, { id: "third" }]);
  fixture.from.mockImplementation(() => {
    let id = "", head = false;
    const b: any = {
      select: (_: string, options?: any) => { head = !!options?.head; return b; },
      eq: (_: string, value: string) => { id = value; return b; },
      order: () => b,
      range: (offset: number) => {
        fixture.calls.push(id);
        if (fixture.failed && id === "third") return Promise.resolve({ error: new Error("read failed") });
        const names: Record<string, string[]> = { root: ["FC VTC", "TAXI"], child: ["FC VTC"], third: ["VTC soir"] };
        return Promise.resolve({ data: offset ? [] : (names[id] ?? []).map((nom) => ({ sessions: { id: nom, nom } })) });
      },
      then: (resolve: any) => Promise.resolve(head ? { count: 10 } : {}).then(resolve),
    };
    return b;
  });
});
afterEach(cleanup);
function mount() {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter><SessionsTab apprenant={{ id: "child", dossier_principal_id: "root" }} /></MemoryRouter>
  </QueryClientProvider>);
}
it("affiche toutes les sessions des dossiers liés, sans répéter une même session", async () => {
  mount();
  await screen.findByRole("heading", { name: "VTC soir" });
  expect(screen.getAllByRole("button", { name: "Ouvrir" })).toHaveLength(3);
  expect(screen.getAllByRole("heading", { name: "FC VTC" })).toHaveLength(1);
  expect(fixture.dossiers).toHaveBeenCalledWith("child", "root");
  expect(new Set(fixture.calls)).toEqual(new Set(["root", "child", "third"]));
});
it("ne présente jamais une lecture partielle comme la liste complète", async () => {
  fixture.failed = true;
  mount();
  await screen.findByRole("button", { name: "Réessayer" });
  expect(screen.queryAllByRole("heading")).toHaveLength(0);
  expect(screen.queryByText("Cet apprenant n'est inscrit à aucune session.")).toBeNull();
});
it("conserve toutes les sessions sur le dossier unique sans dossiers supplémentaires", async () => {
  fixture.dossiers.mockResolvedValue([{ id: "child" }]);
  mount();
  await screen.findByRole("heading", { name: "FC VTC" });
  expect(screen.getAllByRole("button", { name: "Ouvrir" })).toHaveLength(1);
  expect(new Set(fixture.calls)).toEqual(new Set(["child"]));
});