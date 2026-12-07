import { describe, expect, it, vi } from "vitest";
import { enregistrerDevisPersonnel } from "@/lib/devisPersonnelPersistence";

const payload = { prenom: "Hugo", nom: "Longuet" };
const reponseComplete = {
  success: true,
  apprenantId: "6f4c4f6f-4c6f-4e67-8554-000000000001",
  devisId: "6f4c4f6f-4c6f-4e67-8554-000000000002",
  fichierUrl: "https://exemple.invalid/devis.pdf",
};

function reponseHttp(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => typeof body === "string" ? body : JSON.stringify(body),
  } as Response;
}

describe("enregistrement effectif d'un devis personnel", () => {
  it("accepte uniquement la confirmation de la fiche, du devis et du PDF", async () => {
    const fetchMock = vi.fn(async () => reponseHttp(200, reponseComplete));
    await expect(enregistrerDevisPersonnel("https://exemple.invalid", "cle", payload, fetchMock)).resolves.toEqual(reponseComplete);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("refuse un succès partiel sans fiche apprenant", async () => {
    const fetchMock = async () => reponseHttp(200, { ...reponseComplete, apprenantId: null });
    await expect(enregistrerDevisPersonnel("https://exemple.invalid", "cle", payload, fetchMock)).rejects.toThrow("n'a pas confirmé");
  });

  it("refuse un succès partiel sans devis enregistré", async () => {
    const fetchMock = async () => reponseHttp(200, { ...reponseComplete, devisId: null });
    await expect(enregistrerDevisPersonnel("https://exemple.invalid", "cle", payload, fetchMock)).rejects.toThrow("n'a pas confirmé");
  });

  it("refuse un succès partiel sans PDF enregistré", async () => {
    const fetchMock = async () => reponseHttp(200, { ...reponseComplete, fichierUrl: "" });
    await expect(enregistrerDevisPersonnel("https://exemple.invalid", "cle", payload, fetchMock)).rejects.toThrow("n'a pas confirmé");
  });

  it("remonte le refus serveur au lieu de le masquer", async () => {
    const fetchMock = async () => reponseHttp(500, { error: "Fiche non enregistrée" });
    await expect(enregistrerDevisPersonnel("https://exemple.invalid", "cle", payload, fetchMock)).rejects.toThrow("Fiche non enregistrée");
  });

  it("signale une réponse illisible", async () => {
    const fetchMock = async () => reponseHttp(502, "Bad Gateway");
    await expect(enregistrerDevisPersonnel("https://exemple.invalid", "cle", payload, fetchMock)).rejects.toThrow("HTTP 502");
  });
});
