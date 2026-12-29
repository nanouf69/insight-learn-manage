import { readEdgeFunctionError } from "@/lib/edgeFunctionError";
import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { compteSurAutreDossier, messageErreurRegroupement, regrouperParPersonne, resumeDonnees } from "@/lib/regroupementFiches";

const d = (id: string, principal: string | null = null, uid: string | null = null, created = "2026-01-01") =>
  ({ id, dossier_principal_id: principal, auth_user_id: uid, created_at: created });

describe("liste CRM : une carte par personne", () => {
  const tous = [d("a", null, null, "2026-01-01"), d("a2", "a", "u1", "2026-03-01"), d("a3", "a", null, "2026-02-01"), d("b"), d("c", null, "u2")];
  it("réunit les dossiers reliés sous une seule carte et garde les fiches seules telles quelles", () => {
    const g = regrouperParPersonne(tous, tous);
    expect(g.map((x) => x.racine)).toEqual(["a", "b", "c"]);
    expect(g[0].dossiers.map((x) => x.id)).toEqual(["a", "a3", "a2"]);
    expect(g[1].dossiers).toHaveLength(1);
  });
  it("représente la personne par le dossier qui porte le compte, sinon par le dossier principal", () => {
    expect(regrouperParPersonne(tous, tous)[0].representant.id).toBe("a2");
    const sansCompte = [d("p"), d("p2", "p")];
    expect(regrouperParPersonne([sansCompte[1], sansCompte[0]], sansCompte)[0].representant.id).toBe("p");
  });
  it("un filtre qui ne retient qu'un dossier secondaire affiche quand même la personne avec tous ses dossiers", () => {
    const g = regrouperParPersonne([tous[2]], tous);
    expect(g).toHaveLength(1);
    expect(g[0].representant.id).toBe("a3");
    expect(g[0].dossiers).toHaveLength(3);
  });
  it("ne perd ni ne duplique aucun dossier", () => {
    const g = regrouperParPersonne(tous, tous);
    expect(g.flatMap((x) => x.dossiers.map((y) => y.id)).sort()).toEqual(tous.map((x) => x.id).sort());
  });
});

describe("un seul compte par personne", () => {
  const racines = new Set(["a", "c"]);
  it("propose l'activation, jamais la création, quand le compte est sur un autre dossier", () => {
    expect(compteSurAutreDossier(d("a3", "a"), racines)).toBe(true);
    expect(compteSurAutreDossier(d("a", null), racines)).toBe(true);
  });
  it("ne change rien pour le dossier qui porte le compte, une fiche seule ou une lecture indisponible", () => {
    expect(compteSurAutreDossier(d("a2", "a", "u1"), racines)).toBe(false);
    expect(compteSurAutreDossier(d("b"), racines)).toBe(false);
    expect(compteSurAutreDossier(d("a3", "a"), undefined)).toBe(false);
  });
});

describe("messages", () => {
  it("affiche le motif de refus du serveur et jamais une erreur technique brute pour un refus connu", () => {
    expect(messageErreurRegroupement({ code: "P0653", message: "Deux comptes." })).toBe("Deux comptes.");
    expect(messageErreurRegroupement({ code: "42501", message: "x" })).toBe("Action réservée aux administrateurs.");
    expect(messageErreurRegroupement({ code: "57014", message: "timeout" })).toContain("vous pouvez réessayer");
  });
  it("résume les données rattachées sans inventer de valeur", () => {
    expect(resumeDonnees({ factures: 2, documents: 0 })).toBe("2 facture(s)");
    expect(resumeDonnees({})).toBe("Aucune donnée enregistrée");
  });
});

import { anciensNoms, nomComplet } from "@/lib/regroupementFiches";
import { generateSignaturesRassembleesPdf } from "@/lib/pdf/signatures-rassemblees";
import { rassemblerSignatures } from "@/lib/signaturesRassemblees";

describe("identité de la fiche principale", () => {
  const principale = { civilite: "Monsieur", prenom: "Mounir", nom: "ADDAD" };
  const journal = { id: "r", racine_principale: "p", racine_rattachee: "x", created_at: "2026-12-24",
    dossiers: [{ id: "x", nom: "MOUNIR", prenom: "mounir", civilite: null }, { id: "y", nom: "ADDAD", prenom: "Mounir" }] };
  it("affiche l'identité principale et garde l'ancien nom seulement comme mention d'historique", () => {
    expect(nomComplet(principale)).toBe("Monsieur Mounir ADDAD");
    expect(anciensNoms(journal, principale)).toEqual(["mounir MOUNIR"]);
    expect(anciensNoms({ ...journal, dossiers: [{ id: "z" }] }, principale)).toEqual([]);
  });
  it("PDF de signatures rassemblées d'un ancien dossier : nom principal, signatures sources inchangées", () => {
    const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=";
    const sources = [
      { id: "s1", date_emargement: "2026-12-23", demi_journee: "matin", signed_at: "2026-12-23T08:01:00Z", signature_data_url: png, masque: false },
      { id: "s2", date_emargement: "2026-12-23", demi_journee: "apres_midi", signed_at: "2026-12-23T12:05:00Z", signature_data_url: png, masque: false },
    ];
    const copie = JSON.stringify(sources);
    const rows = rassemblerSignatures(sources as any, [], []);
    // le dossier de formation (ancienne fiche « mounir MOUNIR ») porte désormais l'identité de la fiche principale
    const dossierRattache = { id: "x", dossier_principal_id: "p", prenom: principale.prenom, nom: principale.nom };
    const pdf = generateSignaturesRassembleesPdf(dossierRattache, rows);
    expect(pdf.fileName).toMatch(/ADDAD/i);
    expect(pdf.fileName).not.toMatch(/MOUNIR[_-]mounir|mounir[_-]MOUNIR/i);
    expect(rows.map((r) => [r.id, r.signedAt, r.signature])).toEqual(sources.map((s) => [s.id, s.signed_at, s.signature_data_url]));
    expect(JSON.stringify(sources)).toBe(copie);
  });
});

describe("compte déjà sur une autre fiche", () => {
  it("le refus de création nomme l'autre fiche et oriente vers la fusion", async () => {
    const m = await readEdgeFunctionError({ context: new Response(JSON.stringify({ error: "x", code: "email_already_linked", linked_to: { prenom: "Élève", nom: "FICTIF" } })) });
    expect(m).toContain("Élève FICTIF"); expect(m).toContain("Fusionner les fiches");
  });
});
