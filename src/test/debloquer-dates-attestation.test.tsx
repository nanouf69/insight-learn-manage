import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const rpc = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a), from: () => { throw new Error("lecture inattendue"); } } }));
vi.mock("@/components/sessions/SignaturesPapierFC", () => ({ SignaturesPapierFC: () => null }));
import { DebloquerAttestationFC } from "@/components/sessions/DebloquerAttestationFC";
import { chargerDatesPresenceAttestationFC, controlerAttestationFC, messageRefusAttestationFC } from "@/lib/attestationFcVerrou";

const base = { requis: 4, signes: 4, session_id: "decembre", manquants: [] };
beforeEach(() => rpc.mockReset());

describe("attestation FC sur plusieurs sessions d'une même personne", () => {
  it("imprime les jours signés retenus par le serveur, quelle que soit la session ouverte", async () => {
    rpc.mockResolvedValue({ data: { ...base, autorise: true, dates: ["2026-11-17", "2026-12-24"] }, error: null });
    expect(await chargerDatesPresenceAttestationFC("eleve", "novembre")).toEqual(["2026-11-17", "2026-12-24"]);
  });
  it("bloque avec une raison claire tant que les jours ne sont pas confirmés", async () => {
    rpc.mockResolvedValue({ data: { ...base, autorise: false, dates_a_confirmer: ["2026-11-17", "2026-12-24"] }, error: null });
    expect(messageRefusAttestationFC(await controlerAttestationFC("eleve"))).toBe("Attestation bloquée : 4 signatures trouvées, présence du 17/11/2026 et du 24/12/2026 à confirmer avec « Débloquer ».");
    await expect(chargerDatesPresenceAttestationFC("eleve")).rejects.toThrow("à confirmer");
  });
  it("le bouton confirme exactement les jours proposés puis actualise", async () => {
    rpc.mockResolvedValue({ data: { ...base, autorise: true }, error: null });
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    render(<DebloquerAttestationFC inscription={{ id: "i", apprenant: { id: "eleve", prenom: "A", nom: "B" } }} sessionId="s" raison="x" eligible={false}
      datesAConfirmer={["2026-11-17", "2026-12-24"]} onDownload={() => {}} onRefresh={onRefresh} />);
    fireEvent.click(screen.getByRole("button", { name: "Débloquer" }));
    fireEvent.click(await screen.findByRole("button", { name: "Oui, présent le 17/11/2026 et le 24/12/2026" }));
    await waitFor(() => expect(onRefresh).toHaveBeenCalledOnce());
    expect(rpc).toHaveBeenCalledWith("attestation_fc_confirmer_dates", { p_apprenant: "eleve", p_dates: ["2026-11-17", "2026-12-24"] });
  });
});
