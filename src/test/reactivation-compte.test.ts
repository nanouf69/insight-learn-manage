import { describe, expect, it } from "vitest";
import { reactiverSiDesactive, type DepsReactivation, type DemandeReactivation } from "../../supabase/functions/_shared/reactivationCompte";

function banc(o: Partial<{ bloque: boolean; attestation: boolean; leverOk: boolean; journalOk: boolean; lecture: boolean }> = {}) {
  const etat = { bloque: o.bloque ?? true, marque: true, journal: [] as unknown[], leves: 0 };
  const deps: DepsReactivation = {
    async compteBloque() { if (o.lecture === false) throw new Error("x"); return etat.bloque; },
    async fermeParAttestation() { return o.attestation ?? false; },
    async lever() { etat.leves++; if (o.leverOk === false) return false; etat.bloque = false; return true; },
    async journaliser(_a, _b, avant) { if (o.journalOk === false) return false; etat.journal.push(avant); return true; },
    async marquerActif() { etat.marque = false; },
  };
  return { deps, etat };
}
const d: DemandeReactivation = { apprenantId: "a", userId: "u", acteur: "adm", archiveAt: "2026-12-21T17:20:10Z", archivePar: "adm", emailsBloques: false, autorise: true };

describe("Renvoi des accès : un compte désactivé à la main est réactivé", () => {
  it("compte désactivé depuis la fiche : débloqué, ancienne désactivation journalisée, fiche redevenue active", async () => {
    const { deps, etat } = banc();
    expect(await reactiverSiDesactive(deps, d)).toEqual({ etat: "debloque" });
    expect(etat).toMatchObject({ bloque: false, marque: false, journal: [{ archive_at: d.archiveAt, archive_par: "adm" }] });
  });
  it("compte déjà actif : rien n'est touché", async () => {
    const { deps, etat } = banc({ bloque: false });
    expect(await reactiverSiDesactive(deps, d)).toEqual({ etat: "actif" });
    expect(etat.leves).toBe(0); expect(etat.journal).toHaveLength(0);
  });
  it("compte fermé après l'attestation de fin de formation : jamais rouvert", async () => {
    const parJournal = banc({ attestation: true });
    expect(await reactiverSiDesactive(parJournal.deps, d)).toMatchObject({ etat: "refus", code: "ferme_apres_attestation" });
    const parFiche = banc();
    expect(await reactiverSiDesactive(parFiche.deps, { ...d, emailsBloques: true })).toMatchObject({ etat: "refus", code: "ferme_apres_attestation" });
    expect(parJournal.etat.leves + parFiche.etat.leves).toBe(0);
  });
  it("blocage sans désactivation enregistrée, envoi groupé, état illisible : refus sans déblocage", async () => {
    const a = banc(); expect(await reactiverSiDesactive(a.deps, { ...d, archiveAt: null })).toMatchObject({ code: "blocage_inconnu" });
    const b = banc(); expect(await reactiverSiDesactive(b.deps, { ...d, autorise: false })).toMatchObject({ code: "compte_desactive" });
    const c = banc({ lecture: false }); expect(await reactiverSiDesactive(c.deps, d)).toMatchObject({ code: "compte_illisible" });
    expect(a.etat.leves + b.etat.leves + c.etat.leves).toBe(0);
  });
  it("déblocage non confirmé : refus ; journal en échec : débloqué mais marque de la fiche conservée", async () => {
    const a = banc({ leverOk: false });
    expect(await reactiverSiDesactive(a.deps, d)).toMatchObject({ etat: "refus", code: "deblocage_non_confirme" });
    expect(a.etat.marque).toBe(true);
    const b = banc({ journalOk: false });
    expect(await reactiverSiDesactive(b.deps, d)).toEqual({ etat: "debloque" });
    expect(b.etat.marque).toBe(true);
  });
});
