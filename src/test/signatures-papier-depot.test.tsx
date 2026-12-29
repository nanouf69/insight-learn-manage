import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({ docs: [] as any[], papier: [] as any[], upload: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/fcSignaturesPapier", () => ({ chargerPreuvesPapier: async () => [...h.papier] }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  auth: { getUser: async () => ({ data: { user: { id: "admin" } }, error: null }) },
  storage: { from: () => ({ upload: h.upload, getPublicUrl: (p: string) => ({ data: { publicUrl: `x/documents-inscription/${p}` } }) }) },
  from: (table: string) => table === "sessions"
    ? { select: () => ({ eq: () => ({ single: async () => ({ data: { date_debut: "2026-11-19", date_fin: "2026-11-20" }, error: null }) }) }) }
    : table === "documents_inscription"
    ? { select: () => ({ eq: () => ({ order: async () => ({ data: [...h.docs], error: null }) }) }),
        insert: (l: any) => ({ select: () => ({ single: async () => { h.docs.push({ id: "doc1", ...l }); return { data: { id: "doc1" }, error: null }; } }) }) }
    : { insert: (l: any[]) => ({ select: async () => { l.forEach((x, i) => h.papier.push({ ...x, id: String(i), date_emargement: x.date_presence, demi_journee: x.creneau })); return { data: l.map((_, i) => ({ id: String(i) })), error: null }; } }) },
} }));
import { SignaturesPapierFC } from "@/components/sessions/SignaturesPapierFC";

beforeEach(() => { h.docs = []; h.papier = []; h.upload.mockReset().mockResolvedValue({ error: null }); });

it("dossier sans feuille : raison affichée, dépôt, puis enregistrement des créneaux", async () => {
  render(<QueryClientProvider client={new QueryClient()}><SignaturesPapierFC sessionId="taxi" initialInscriptionId="i"
    inscriptions={[{ id: "i", apprenant: { id: "eleve", prenom: "A", nom: "B" } }]} /></QueryClientProvider>);
  await screen.findByText(/Aucune feuille signée dans ce dossier/);
  const cases = await screen.findAllByRole("checkbox"); expect(cases).toHaveLength(4);
  cases.forEach((c) => fireEvent.click(c));
  const bouton = screen.getByRole("button", { name: "Enregistrer les créneaux cochés" });
  expect(bouton).toBeDisabled(); screen.getByText(/Choisissez ou ajoutez la feuille signée/);
  fireEvent.change(screen.getByLabelText("Fichier de la feuille signée"), { target: { files: [new File(["x"], "feuille.pdf", { type: "application/pdf" })] } });
  await waitFor(() => expect(bouton).toBeEnabled());
  fireEvent.click(bouton);
  await waitFor(() => expect(h.papier).toHaveLength(4));
  expect(h.papier.every((p) => p.document_id === "doc1" && p.session_id === "taxi")).toBe(true);
});
