// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { etatCreneauxDossier, creneauxASigner } from "@/lib/emargementManquants";

// Données entièrement fictives.
const f = (date: string, creneau: string, ouverte: boolean, pratique = false) => ({
  date_cours: date, creneau: creneau as any, debut: creneau === "matin" ? "09:00:00" : "13:00:00", fin: creneau === "matin" ? "12:00:00" : "16:00:00",
  pratique, ouvre_le: `${date}T07:30:00Z`, serveur_le: "2026-12-08T09:00:00Z", ouverte,
});
const l = (date: string, demi: string, sig: string | null, absent = false) => ({ id: `${date}-${demi}`, date_emargement: date, demi_journee: demi, signature_data_url: sig, signed_at: "2026-12-01T10:00:00Z", absent });

describe("créneaux manquants de l'élève", () => {
  it("un créneau passé vide est signable ; date ou heure passée n'empêche rien", () => {
    const r = etatCreneauxDossier("a", false, [f("2026-11-02", "matin", true), f("2026-11-02", "apres_midi", true)], []);
    expect(r.map(c => c.etat)).toEqual(["a_signer", "a_signer"]);
  });
  it("un créneau déjà signé ou en absence déclarée n'est jamais proposé", () => {
    const r = etatCreneauxDossier("a", false, [f("2026-11-02", "matin", true), f("2026-11-02", "apres_midi", true), f("2026-11-03", "matin", true)],
      [l("2026-11-02", "matin", "data:image/png;base64,AAA"), l("2026-11-02", "apres-midi", null, true)]);
    expect(r.map(c => c.etat)).toEqual(["signe", "absence", "a_signer"]);
    expect(r[0].signeLe).toBe("2026-12-01T10:00:00Z");
    expect(creneauxASigner([{ apprenantId: "a", lie: false, creneaux: r }])).toHaveLength(1);
  });
  it("une ligne vide pré-générée reste un créneau à signer, jamais une présence", () => {
    const r = etatCreneauxDossier("a", false, [f("2026-11-02", "matin", true)], [l("2026-11-02", "matin", "  ")]);
    expect(r[0].etat).toBe("a_signer");
    expect(r[0].signeLe).toBeNull();
  });
  it("aujourd'hui suit l'ouverture décidée par le serveur ; demain fermé n'est pas listé", () => {
    const r = etatCreneauxDossier("a", false, [f("2026-12-08", "matin", true, true), f("2026-12-08", "apres_midi", false, true), f("2026-12-09", "matin", false)], []);
    expect(r.map(c => [c.date, c.etat])).toEqual([["2026-12-08", "a_signer"], ["2026-12-08", "pas_encore_ouvert"]]);
  });
  it("le dossier lié garde son propre identifiant", () => {
    const r = etatCreneauxDossier("lie", true, [f("2026-11-02", "matin", true)], []);
    expect(r[0]).toMatchObject({ apprenantId: "lie", lie: true });
  });
});

describe("accès persistant dans l'espace cours", () => {
  const src = readFileSync("src/pages/CoursPublic.tsx", "utf8");
  const modal = readFileSync("src/components/cours-en-ligne/EmargementFCModal.tsx", "utf8");
  const liste = readFileSync("src/components/cours-en-ligne/SignaturesManquantes.tsx", "utf8");
  it("le bouton est rendu dans l'accueil et dans un module", () => {
    expect(src).toContain("Signer les créneaux manquants");
    expect(src.match(/\{listeCreneauxManquants\}/g)).toHaveLength(2);
  });
  it("une erreur de lecture n'est jamais présentée comme « tout signé »", () => {
    expect(liste.indexOf("erreur ?")).toBeLessThan(liste.indexOf("Aucun créneau ouvert ne reste à signer"));
    expect(src).toContain("Rien n'indique que tout est signé");
  });
  it("la feuille d'un créneau passé annonce l'heure réelle du dépôt et garde la confirmation de présence", () => {
    expect(modal).toContain("L'heure enregistrée sera l'heure réelle de votre dépôt");
    expect(modal).toContain("Je confirme avoir été réellement présent au lieu de formation");
    expect(modal).not.toMatch(/signed_at\s*:/); // l'heure est fixée par le serveur, jamais par le navigateur
  });
});
