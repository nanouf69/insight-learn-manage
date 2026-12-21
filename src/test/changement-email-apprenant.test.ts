import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { changerEmail, masquerEmail, normaliserEmail, type DepsChangementEmail } from "../../supabase/functions/_shared/changementEmail";

// Données fictives uniquement : base et comptes en mémoire, transport de mail simulé (aucun mail réel).
function banc() {
  const fiches = new Map<string, any>([
    ["f1", { id: "f1", email: "Ancienne@Exemple.fr", auth_user_id: "u1", deleted_at: null, prenom: "Léa", emails_bloques: false }],
    ["f2", { id: "f2", email: "autre@exemple.fr", auth_user_id: "u2", deleted_at: null }],
    ["f3", { id: "f3", email: "sanscompte@exemple.fr", auth_user_id: null, deleted_at: null }],
    ["f4", { id: "f4", email: "reinscrit@exemple.fr", auth_user_id: null, deleted_at: null }],
  ]);
  const comptes = new Map<string, any>([
    ["u1", { id: "u1", email: "ancienne@exemple.fr", motDePasse: "hash-1" }],
    ["u2", { id: "u2", email: "autre@exemple.fr", motDePasse: "hash-2" }],
    ["u9", { id: "u9", email: "orphelin@exemple.fr", motDePasse: "hash-9" }],
  ]);
  const profils = new Map<string, string>([["u1", "ancienne@exemple.fr"]]);
  const journal: any[] = []; const mails: { to: string; sujet: string }[] = []; const alertes: string[] = [];
  const pannes = { base: null as null | string, compte: 0, retour: false, mail: null as null | "erreur" | "bloque", cas: false, enCours: false, aveugle: false };
  let appelsCompte = 0;
  const d: DepsChangementEmail = {
    lireFiche: async (id) => (fiches.has(id) ? { ...fiches.get(id) } : null),
    lireCompte: async (uid) => (comptes.has(uid) ? { id: uid, email: comptes.get(uid).email } : null),
    compteParEmail: async (e) => pannes.aveugle ? null : [...comptes.values()].find((c) => c.email === e) ?? null,
    autresFiches: async (e, sauf) => [...fiches.values()].filter((f) => f.id !== sauf && !f.deleted_at && (f.email ?? "").toLowerCase() === e),
    reserver: async (l) => { if (pannes.enCours || journal.some((j) => j.apprenant_id === l.apprenant_id && j.statut === "en_cours")) return null; journal.push({ ...l, id: `j${journal.length}`, statut: "en_cours" }); return `j${journal.length - 1}`; },
    cloturer: async (id, v) => { Object.assign(journal.find((j) => j.id === id), v); },
    majCompte: async (uid, email) => {
      appelsCompte++;
      if (pannes.compte === appelsCompte) throw new Error("service indisponible");
      if (pannes.retour && appelsCompte === 2) throw new Error("retour impossible");
      if ([...comptes.values()].some((c) => c.id !== uid && c.email === email)) throw new Error("A user with this email address has already been registered");
      comptes.get(uid).email = email;
    },
    majBase: async (id, attendu, nouveau) => {
      if (pannes.base) throw new Error(pannes.base);
      const f = fiches.get(id);
      if (pannes.cas || f.email !== attendu) return false;
      f.email = nouveau; if (f.auth_user_id) profils.set(f.auth_user_id, nouveau); return true;
    },
    alerter: async (t, m) => { alertes.push(`${t} ${m}`); },
    envoyer: async (to, sujet) => { if (pannes.mail === "erreur") throw new Error("délai dépassé"); if (pannes.mail === "bloque") return false; mails.push({ to, sujet }); return true; },
  };
  const changer = (apprenantId: string, email: unknown, plus: object = {}) => changerEmail(d, { apprenantId, email, origine: "test", acteur: "admin-fictif", ...plus });
  return { fiches, comptes, profils, journal, mails, alertes, pannes, changer };
}

describe("changement d'adresse e-mail d'un élève", () => {
  it("normalise et valide l'adresse", () => {
    expect(normaliserEmail("  Lea.DUPONT@Exemple.FR ")).toBe("lea.dupont@exemple.fr");
    for (const v of ["", "rrt", "a@b", "a b@c.fr", "a@b.fr;c@d.fr", "é@exemple.fr", null, 12, "x".repeat(250) + "@a.fr"]) expect(normaliserEmail(v)).toBeNull();
    expect(masquerEmail("nouvelle@exemple.fr")).toBe("n••••••@exemple.fr");
  });

  it("nouvelle adresse : même compte, même mot de passe, fiche, profil et identifiant alignés", async () => {
    const b = banc();
    const r = await b.changer("f1", " Nouvelle@Exemple.fr ");
    expect(r).toMatchObject({ ok: true, statut: "applique", email: "nouvelle@exemple.fr", compte: true, notif_ancienne: "envoye", notif_nouvelle: "envoye" });
    expect([...b.comptes.keys()]).toEqual(["u1", "u2", "u9"]); // aucun compte créé ni supprimé
    expect(b.comptes.get("u1")).toEqual({ id: "u1", email: "nouvelle@exemple.fr", motDePasse: "hash-1" });
    expect(b.fiches.get("f1")).toMatchObject({ email: "nouvelle@exemple.fr", auth_user_id: "u1" });
    expect(b.profils.get("u1")).toBe("nouvelle@exemple.fr");
    expect(b.journal).toHaveLength(1);
    expect(b.journal[0]).toMatchObject({ statut: "applique", ancienne_fiche: "Ancienne@Exemple.fr", ancienne_connexion: "ancienne@exemple.fr", nouvelle: "nouvelle@exemple.fr" });
  });

  it("l'ancienne adresse ne sert plus à la connexion et reçoit un avis sans la nouvelle adresse en clair", async () => {
    const b = banc();
    await b.changer("f1", "nouvelle@exemple.fr");
    expect([...b.comptes.values()].some((c) => c.email === "ancienne@exemple.fr")).toBe(false);
    expect(b.mails.map((m) => m.to)).toEqual(["ancienne@exemple.fr", "nouvelle@exemple.fr"]);
  });

  it("même demande répétée : rien de plus, aucun second mail", async () => {
    const b = banc();
    await b.changer("f1", "nouvelle@exemple.fr");
    const r = await b.changer("f1", "NOUVELLE@exemple.fr");
    expect(r).toMatchObject({ ok: true, statut: "inchange" });
    expect(b.mails).toHaveLength(2); expect(b.journal).toHaveLength(1);
  });

  it("collision avec un autre compte : refus, rien modifié", async () => {
    const b = banc();
    const r = await b.changer("f1", "orphelin@exemple.fr");
    expect(r).toMatchObject({ ok: false, code: "email_compte_existant", http: 409 });
    expect(b.comptes.get("u1").email).toBe("ancienne@exemple.fr"); expect(b.fiches.get("f1").email).toBe("Ancienne@Exemple.fr");
    expect(b.mails).toHaveLength(0); expect(b.journal).toHaveLength(0);
  });

  it("collision avec un autre dossier ayant son compte : refus", async () => {
    const b = banc(); b.comptes.get("u2").email = "ailleurs@exemple.fr"; // la fiche f2 garde autre@exemple.fr
    const r = await b.changer("f1", "autre@exemple.fr");
    expect(r).toMatchObject({ ok: false, code: "email_autre_dossier" });
    expect(b.comptes.get("u1").email).toBe("ancienne@exemple.fr");
  });

  it("collision vue seulement au moment d'écrire le compte (course) : refus sans modification", async () => {
    const b = banc(); b.pannes.aveugle = true; // le contrôle préalable ne voit pas l'autre compte
    const r = await b.changer("f1", "orphelin@exemple.fr");
    expect(r).toMatchObject({ ok: false, code: "email_compte_existant", http: 409 });
    expect(b.fiches.get("f1").email).toBe("Ancienne@Exemple.fr"); expect(b.comptes.get("u1").email).toBe("ancienne@exemple.fr");
    expect(b.journal[0].statut).toBe("refuse"); expect(b.mails).toHaveLength(0);
  });

  it("le compte refuse : rien n'est modifié, opération close « refuse »", async () => {
    const b = banc(); b.pannes.compte = 1;
    const r = await b.changer("f1", "nouvelle@exemple.fr");
    expect(r).toMatchObject({ ok: false, code: "compte_refus" });
    expect(b.fiches.get("f1").email).toBe("Ancienne@Exemple.fr"); expect(b.comptes.get("u1").email).toBe("ancienne@exemple.fr");
    expect(b.journal[0].statut).toBe("refuse"); expect(b.mails).toHaveLength(0);
  });

  it("la fiche ne s'enregistre pas : le compte revient à son adresse d'avant, message explicite", async () => {
    const b = banc(); b.pannes.base = "délai dépassé";
    const r = await b.changer("f1", "nouvelle@exemple.fr");
    expect(r).toMatchObject({ ok: false, code: "base_refus" });
    expect(b.comptes.get("u1")).toMatchObject({ email: "ancienne@exemple.fr", motDePasse: "hash-1" });
    expect(b.fiches.get("f1").email).toBe("Ancienne@Exemple.fr"); expect(b.profils.get("u1")).toBe("ancienne@exemple.fr");
    expect(b.journal[0].statut).toBe("annule"); expect(b.mails).toHaveLength(0);
  });

  it("retour en arrière impossible : jamais silencieux (alerte + message de contrôle manuel)", async () => {
    const b = banc(); b.pannes.base = "délai dépassé"; b.pannes.retour = true;
    const r = await b.changer("f1", "nouvelle@exemple.fr");
    expect(r).toMatchObject({ ok: false, code: "etat_incoherent" });
    expect((r as any).message).toMatch(/Contrôle manuel/);
    expect(b.journal[0].statut).toBe("incoherent"); expect(b.alertes).toHaveLength(1); expect(b.mails).toHaveLength(0);
  });

  it("fiche modifiée entre-temps : refus, compte remis en place", async () => {
    const b = banc(); b.pannes.cas = true;
    const r = await b.changer("f1", "nouvelle@exemple.fr");
    expect(r).toMatchObject({ ok: false, code: "email_concurrent", http: 409 });
    expect(b.comptes.get("u1").email).toBe("ancienne@exemple.fr");
  });

  it("deux demandes en même temps : la seconde est refusée sans rien toucher", async () => {
    const b = banc(); b.pannes.enCours = true;
    const r = await b.changer("f1", "nouvelle@exemple.fr");
    expect(r).toMatchObject({ ok: false, code: "operation_en_cours", http: 409 });
    expect(b.comptes.get("u1").email).toBe("ancienne@exemple.fr"); expect(b.fiches.get("f1").email).toBe("Ancienne@Exemple.fr");
  });

  it("élève sans compte : seule la fiche change, aucun compte créé, aucun avis", async () => {
    const b = banc();
    const r = await b.changer("f3", "Nouveau@Exemple.fr");
    expect(r).toMatchObject({ ok: true, statut: "applique", compte: false, notif_ancienne: null, notif_nouvelle: null });
    expect(b.fiches.get("f3")).toMatchObject({ email: "nouveau@exemple.fr", auth_user_id: null });
    expect(b.comptes.size).toBe(3); expect(b.mails).toHaveLength(0);
  });

  it("élève sans compte, adresse déjà portée par un autre dossier : accepté avec avertissement", async () => {
    const b = banc();
    const r = await b.changer("f3", "reinscrit@exemple.fr");
    expect(r).toMatchObject({ ok: true, statut: "applique" });
    expect((r as any).avertissements[0]).toMatch(/1 autre\(s\) dossier/);
  });

  it("fiche déjà à la bonne adresse mais identifiant resté ancien : seul le compte est aligné", async () => {
    const b = banc(); b.fiches.get("f1").email = "nouvelle@exemple.fr";
    const r = await b.changer("f1", "nouvelle@exemple.fr");
    expect(r).toMatchObject({ ok: true, statut: "applique" });
    expect(b.comptes.get("u1")).toMatchObject({ id: "u1", email: "nouvelle@exemple.fr", motDePasse: "hash-1" });
  });

  it("avis : bloqué si l'élève ne reçoit plus de mails, « inconnu » jamais rejoué, option sans avis à la nouvelle adresse", async () => {
    const b = banc(); b.fiches.get("f1").emails_bloques = true;
    expect(await b.changer("f1", "n1@exemple.fr")).toMatchObject({ notif_ancienne: "bloque", notif_nouvelle: "bloque" });
    const c = banc(); c.pannes.mail = "erreur";
    expect(await c.changer("f1", "n1@exemple.fr")).toMatchObject({ ok: true, statut: "applique", notif_ancienne: "inconnu", notif_nouvelle: "inconnu" });
    expect(c.mails).toHaveLength(0);
    const e = banc();
    expect(await e.changer("f1", "n1@exemple.fr", { sansAvisNouvelle: true })).toMatchObject({ notif_ancienne: "envoye", notif_nouvelle: "non_envoye" });
    expect(e.mails.map((m) => m.to)).toEqual(["ancienne@exemple.fr"]);
  });

  it("refus sans effet : adresse invalide, dossier inconnu, corbeille, compte introuvable", async () => {
    const b = banc();
    expect(await b.changer("f1", "pas-une-adresse")).toMatchObject({ ok: false, code: "email_invalide", http: 400 });
    expect(await b.changer("zz", "a@exemple.fr")).toMatchObject({ ok: false, code: "dossier_introuvable" });
    b.fiches.get("f2").deleted_at = "2026-12-01"; expect(await b.changer("f2", "a@exemple.fr")).toMatchObject({ ok: false, code: "dossier_corbeille" });
    b.fiches.get("f3").auth_user_id = "inconnu"; expect(await b.changer("f3", "a@exemple.fr")).toMatchObject({ ok: false, code: "compte_introuvable" });
    expect(b.journal).toHaveLength(0); expect(b.mails).toHaveLength(0);
  });

  it("lien du dossier de bienvenue : jamais de changement d'identifiant, autre dossier = refus", async () => {
    const b = banc();
    expect(await b.changer("f1", "nouvelle@exemple.fr", { parcoursEleve: true })).toMatchObject({ ok: false, code: "compte_existant" });
    expect(await b.changer("f3", "reinscrit@exemple.fr", { parcoursEleve: true })).toMatchObject({ ok: false, code: "email_conflit" });
    expect(await b.changer("f3", "libre@exemple.fr", { parcoursEleve: true })).toMatchObject({ ok: true, statut: "applique" });
    expect(b.comptes.get("u1").email).toBe("ancienne@exemple.fr");
  });

  it("tous les parcours passent par la logique unique", () => {
    const lire = (p: string) => readFileSync(p, "utf8");
    expect(lire("src/components/apprenants/ApprenantEditForm.tsx")).toContain("changerEmailApprenant(apprenant.id, newEmail)");
    expect(lire("src/components/examens/ExamenReussitePage.tsx")).not.toMatch(/update\(\{ email: trimmed/);
    for (const f of ["resend-credentials", "onboarding-invitation", "changer-email-apprenant"]) {
      const s = lire(`supabase/functions/${f}/index.ts`);
      expect(s).toContain("changerEmail(depsChangementEmail(");
      expect(s).not.toMatch(/updateUserById\([^)]*\{\s*email/s);
    }
    const sql = lire("docs/sql-revue/2026-12-21-changement-email-apprenant.sql");
    expect(sql).toContain("trg_00_garde_email_compte"); expect(sql).toContain("P0570");
    expect(sql).not.toMatch(/\b(DROP|DELETE|TRUNCATE)\b/);
  });
});
