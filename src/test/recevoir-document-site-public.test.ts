import { describe, expect, it } from "vitest";
import { recevoirDocumentSite, type DemandeSite, type DepsReception } from "../../supabase/functions/recevoir-document-site-public/core";

const pdf = new TextEncoder().encode("%PDF-1.4 contenu fictif");
const demande: DemandeSite = {
  type_document: "location_vehicule_taxi", prenom: "Client", nom: "Fictif", email: "client.fictif@example.test",
  telephone: "0600000000", adresse: "1 rue du Test", code_postal: "69000", ville: "Lyon", montant: 149,
  date_souhaitee: "18/12/2026",
};

function faux(opts: { fiches?: string[]; signatureOk?: boolean } = {}) {
  const etat = { fichiers: [] as string[], fiches: [] as Record<string, unknown>[], devis: [] as Record<string, unknown>[] };
  const deps: DepsReception = {
    empreinte: async () => "abc123",
    urlFichier: (c) => `https://stockage/${c}`,
    devisParFichier: async (url) => { const i = etat.devis.findIndex((d) => d.fichier_url === url); return i >= 0 ? `devis-${i}` : null; },
    deposer: async (c) => { if (!etat.fichiers.includes(c)) etat.fichiers.push(c); },
    signatureValide: async () => opts.signatureOk === true,
    octetsSignature: () => new Uint8Array([1]),
    fichesCorrespondantes: async () => opts.fiches ?? [],
    creerFiche: async (f) => { etat.fiches.push(f); return `fiche-${etat.fiches.length - 1}`; },
    creerDevis: async (d) => { etat.devis.push(d); return `devis-${etat.devis.length - 1}`; },
    maintenant: () => new Date("2026-12-07T23:30:00Z"),
  };
  return { deps, etat };
}

describe("réception d'un document du site public", () => {
  it("crée la fiche et le document, non signé, sans relance de bienvenue", async () => {
    const { deps, etat } = faux();
    const r = await recevoirDocumentSite(deps, demande, pdf);
    expect(r).toMatchObject({ ok: true, deja_enregistre: false, signe: false });
    expect(etat.fiches).toHaveLength(1);
    expect(etat.fiches[0]).toMatchObject({ source_inscription: "site_public", relance_dossier_bienvenue_exclu: true, type_apprenant: "taxi", montant_ttc: 149 });
    expect(etat.devis[0]).toMatchObject({ apprenant_id: "fiche-0", modele: "contrat_location", montant: "149 €", statut: "telecharge", signed_at: null, devis_signe_url: null, date_devis: "2026-12-08" });
  });

  it("le même PDF renvoyé ne crée ni seconde fiche ni second document", async () => {
    const { deps, etat } = faux();
    await recevoirDocumentSite(deps, demande, pdf);
    const r = await recevoirDocumentSite(deps, demande, pdf);
    expect(r).toMatchObject({ ok: true, deja_enregistre: true, reference: "devis-0" });
    expect(etat.fiches).toHaveLength(1);
    expect(etat.devis).toHaveLength(1);
  });

  it("rattache à la fiche existante unique sans en créer une autre", async () => {
    const { deps, etat } = faux({ fiches: ["fiche-existante"] });
    await recevoirDocumentSite(deps, demande, pdf);
    expect(etat.fiches).toHaveLength(0);
    expect(etat.devis[0].apprenant_id).toBe("fiche-existante");
  });

  it("plusieurs fiches identiques : aucun rattachement automatique, nouvelle fiche signalée", async () => {
    const { deps, etat } = faux({ fiches: ["a", "b"] });
    await recevoirDocumentSite(deps, demande, pdf);
    expect(etat.fiches).toHaveLength(1);
    expect(String(etat.fiches[0].notes)).toContain("aucun rattachement automatique");
  });

  it("n'est signé que si le tracé transmis est vérifié", async () => {
    const invalide = faux({ signatureOk: false });
    await recevoirDocumentSite(invalide.deps, { ...demande, signature: "data:image/png;base64,AAAA" }, pdf);
    expect(invalide.etat.devis[0]).toMatchObject({ statut: "telecharge", signed_at: null });
    expect(invalide.etat.fichiers).toHaveLength(1);

    const valide = faux({ signatureOk: true });
    const r = await recevoirDocumentSite(valide.deps, { ...demande, signature: "data:image/png;base64,AAAA" }, pdf);
    expect(r).toMatchObject({ ok: true, signe: true });
    expect(valide.etat.devis[0]).toMatchObject({ statut: "signe", signed_at: "2026-12-07T23:30:00.000Z" });
    expect(valide.etat.fichiers.some((f) => f.endsWith("_signature.png"))).toBe(true);
  });

  it("refuse un fichier qui n'est pas un PDF, sans rien écrire", async () => {
    const { deps, etat } = faux();
    const r = await recevoirDocumentSite(deps, demande, new TextEncoder().encode("<html>"));
    expect(r).toMatchObject({ ok: false, statut: 400 });
    expect(etat.fichiers.length + etat.fiches.length + etat.devis.length).toBe(0);
  });
});
