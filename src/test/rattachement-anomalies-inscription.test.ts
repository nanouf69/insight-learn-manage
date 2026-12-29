import { describe, expect, it, vi } from "vitest";

// Données fictives uniquement : aucun appel au serveur, aucun mail.
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { debutLibelleCatalogue, filiereInitiale, resoudreSessionInitiale, type SessionRattachement } from "@/lib/rattachementSession";
import { detecterAnomalies, maintenantParisAnomalies, type ContexteAnomalies, type DossierAnomalie, memePersonneProbable } from "@/lib/anomaliesInscription";
import { DEFAULT_MODULES_BY_TYPE } from "@/components/cours-en-ligne/modules-config";

const S = (id: string, nom: string, debut: string, fin: string, types: string[], extra: Partial<SessionRattachement> = {}): SessionRattachement =>
  ({ id, nom, date_debut: debut, date_fin: fin, types_apprenant: types, creneaux: [], type_session: "theorique", ...extra });
const sessions = [
  S("taxi-ta", "Session TAXI et TA - Du 4 au 25 janvier 2027", "2027-01-04", "2027-01-25", ["TAXI", "TA"]),
  S("vtc-jour", "Session VTC et TAXI - Du 11 au 24 janvier 2027", "2027-01-11", "2027-01-24", ["VTC", "TAXI"]),
  S("vtc-soir", "Formation VTC cours du soir - Du 11 au 24 janvier 2027", "2027-01-11", "2027-01-24", ["VTC"], { creneaux: ["17h-21h"] }),
  S("fc-vtc", "Formation Continue VTC - 23 et 24 décembre 2026", "2026-12-23", "2026-12-24", ["PA VTC"]),
  S("pratique", "Formation pratique VTC - 18/01/2027", "2027-01-18", "2027-01-18", ["VTC"], { type_session: "pratique_vtc" }),
  S("examen", "Session examen — 26 janvier 2027", "2027-01-26", "2027-01-26", [], { type_session: "examen" }),
];
const fiche = (p: Partial<DossierAnomalie> = {}): DossierAnomalie => ({
  id: "a1", nom: "FICTIF", prenom: "Élève", email: "eleve.fictif@example.test", statut: "inscrit", type_apprenant: "vtc", formation_choisie: "vtc-exam",
  creneau_horaire: "journee", date_formation_catalogue: "Du lundi 11 au vendredi 22 janvier 2027", date_debut_formation: "2027-01-11", date_fin_formation: "2027-01-22",
  date_debut_cours_en_ligne: "2027-01-11", date_fin_cours_en_ligne: "2027-01-22", modules_autorises: [...DEFAULT_MODULES_BY_TYPE.vtc], auth_user_id: null, dossier_principal_id: null, ...p,
});
const ctx = (p: Partial<ContexteAnomalies> = {}): ContexteAnomalies => ({
  aujourdhui: "2027-01-05", heureParis: 10, sessions, inscriptions: [], compteDansGroupe: false, mailIdentifiants: false, dernierEssai: null, doublons: [], doublonsInscription: 0, ...p,
});
const codes = (d: DossierAnomalie, c: ContexteAnomalies) => detecterAnomalies(d, c).map(a => a.code);

describe("Rattachement automatique à la bonne session", () => {
  it("lit les libellés 2027 du catalogue (cause prouvée : seuls les libellés 2026 étaient connus)", () => {
    expect(debutLibelleCatalogue("Du lundi 11 au vendredi 22 janvier 2027")).toBe("2027-01-11");
    expect(debutLibelleCatalogue("Du lundi 22 novembre au vendredi 3 décembre 2027")).toBe("2027-11-22");
    expect(debutLibelleCatalogue("Du 29 juin au 20 juillet 2026")).toBe("2026-06-29");
    expect(debutLibelleCatalogue("Du 20 décembre au 5 janvier 2028")).toBe("2027-12-20");
    expect(debutLibelleCatalogue("manuel")).toBeNull();
  });
  it("VTC journée, VTC soir, TAXI et TA vont chacun dans leur session", () => {
    const r = (p: Partial<DossierAnomalie>) => resoudreSessionInitiale(fiche(p), sessions);
    expect(r({})).toMatchObject({ etat: "unique", session: { id: "vtc-jour" } });
    expect(r({ creneau_horaire: "soiree" })).toMatchObject({ etat: "unique", session: { id: "vtc-soir" } });
    expect(r({ type_apprenant: "taxi", formation_choisie: "taxi-exam", date_formation_catalogue: "Du lundi 4 au lundi 25 janvier 2027", date_debut_formation: "2027-01-04" })).toMatchObject({ etat: "unique", session: { id: "taxi-ta" } });
    expect(r({ type_apprenant: "ta", formation_choisie: "passerelle-taxi", date_formation_catalogue: null, date_debut_formation: "2027-01-04" })).toMatchObject({ etat: "unique", session: { id: "taxi-ta" } });
  });
  it("n'invente rien : VA sans session, créneau inconnu, date illisible = message, jamais de choix arbitraire", () => {
    const va = resoudreSessionInitiale(fiche({ type_apprenant: "va", formation_choisie: "passerelle-vtc" }), sessions);
    expect(va.etat).toBe("aucune");
    const inconnu = resoudreSessionInitiale(fiche({ creneau_horaire: null }), sessions);
    expect(inconnu).toMatchObject({ etat: "plusieurs" });
    expect((inconnu as any).candidates.map((s: any) => s.id).sort()).toEqual(["vtc-jour", "vtc-soir"]);
    expect(resoudreSessionInitiale(fiche({ date_formation_catalogue: null, date_debut_formation: null }), sessions).etat).toBe("sans_date");
  });
  it("e-learning et formation continue : pas de session théorique initiale attendue", () => {
    expect(filiereInitiale(fiche({ type_apprenant: "vtc-e", formation_choisie: "vtc-elearning-1099" }))).toMatchObject({ filiere: null, motif: "elearning" });
    expect(filiereInitiale(fiche({ type_apprenant: "PA VTC", formation_choisie: "formation-continue-vtc" }))).toMatchObject({ filiere: null, motif: "formation_continue" });
    expect(filiereInitiale(fiche({ type_apprenant: "vtc", formation_choisie: "pratique-vtc" }))).toMatchObject({ filiere: null, motif: "hors_parcours" });
  });
});

describe("Détection des anomalies réelles", () => {
  it("nouvelle inscription sans session : alerte avec la session à rejoindre ; une fois ajoutée, plus d'alerte (persistant après relecture)", () => {
    const a = detecterAnomalies(fiche(), ctx());
    expect(a.map(x => x.code)).toEqual(["non_rattache"]);
    expect(a[0].action).toMatchObject({ type: "rattacher", session: { id: "vtc-jour" } });
    expect(codes(fiche(), ctx({ inscriptions: [sessions[1]] }))).toEqual([]);
  });
  it("compte programmé : aucune alerte avant la date, ni le jour même avant l'heure prévue ; alerte après l'échéance", () => {
    const dans = [sessions[1]];
    expect(codes(fiche(), ctx({ inscriptions: dans, aujourdhui: "2027-01-10", heureParis: 23 }))).toEqual([]);
    expect(codes(fiche(), ctx({ inscriptions: dans, aujourdhui: "2027-01-11", heureParis: 6 }))).toEqual([]);
    expect(codes(fiche(), ctx({ inscriptions: dans, aujourdhui: "2027-01-11", heureParis: 9 }))).toEqual(["compte_non_cree"]);
    expect(codes(fiche(), ctx({ inscriptions: dans, aujourdhui: "2027-01-12", heureParis: 0 }))).toEqual(["compte_non_cree"]);
  });
  it("échec puis reprise : la cause affichée est celle du journal ; sans journal, la cause est dite inconnue ; après création, plus d'alerte", () => {
    const c = ctx({ inscriptions: [sessions[1]], aujourdhui: "2027-01-12" });
    const echec = detecterAnomalies(fiche(), { ...c, dernierEssai: { date: "2027-01-11T06:00:05Z", succes: false, ignore: false, erreur: "Database error creating new user" } })[0];
    expect(echec.cause).toContain("Database error creating new user");
    expect(echec.action).toEqual({ type: "creer_compte" });
    expect(detecterAnomalies(fiche(), c)[0].cause).toContain("la cause n'est pas connue");
    expect(codes(fiche({ auth_user_id: "u1" }), { ...c, mailIdentifiants: true })).toEqual([]);
  });
  it("compte préexistant / plusieurs formations : le compte de la personne sert au nouveau dossier, aucune création demandée", () => {
    const c = ctx({ inscriptions: [sessions[1]], aujourdhui: "2027-01-12", compteDansGroupe: true, mailIdentifiants: true });
    expect(codes(fiche({ dossier_principal_id: "racine" }), c)).toEqual([]);
  });
  it("compte existant sur une fiche non regroupée : décision à prendre, jamais de création proposée", () => {
    const a = detecterAnomalies(fiche(), ctx({ inscriptions: [sessions[1]], aujourdhui: "2027-01-12", dernierEssai: { date: "2027-01-12T06:00:00Z", succes: false, ignore: true, erreur: "Réinscription : compte déjà lié au dossier du 25/02/2026 — décision Admin requise" } }));
    expect(a[0]).toMatchObject({ code: "compte_bloque", action: { type: "aucune" } });
  });
  it("identifiants non générés : compte présent sans mail d'accès enregistré", () => {
    expect(codes(fiche({ auth_user_id: "u1" }), ctx({ inscriptions: [sessions[1]], aujourdhui: "2027-01-12" }))).toEqual(["identifiants_non_generes"]);
  });
  it("changement de session ou mauvaise formation : signalé, rien n'est retiré", () => {
    // Fiche passée au cours du soir alors que l'inscription est en journée.
    expect(codes(fiche({ creneau_horaire: "soiree" }), ctx({ inscriptions: [sessions[1]] }))).toEqual(["non_rattache", "mauvaise_session"]);
    // TA inscrit dans une session VTC du soir.
    expect(codes(fiche({ type_apprenant: "ta", formation_choisie: "passerelle-taxi", creneau_horaire: null, date_formation_catalogue: null, date_debut_formation: "2027-01-04" }), ctx({ inscriptions: [sessions[2]] }))).toContain("mauvaise_session");
    // TAXI inscrit dans « TAXI et TA » et, par inscription croisée, dans « VTC et TAXI » : normal.
    expect(codes(fiche({ type_apprenant: "taxi", formation_choisie: "taxi-exam", modules_autorises: [...DEFAULT_MODULES_BY_TYPE.taxi], date_formation_catalogue: null, date_debut_formation: "2027-01-04" }), ctx({ inscriptions: [sessions[0], sessions[1]] }))).toEqual([]);
  });
  it("même programme : un module prévu absent est signalé avec un ajout seul ; les modules en plus ne sont jamais retirés", () => {
    const sans8 = DEFAULT_MODULES_BY_TYPE.vtc.filter(m => m !== 8);
    const a = detecterAnomalies(fiche({ modules_autorises: sans8 }), ctx({ inscriptions: [sessions[1]] }));
    expect(a).toHaveLength(1);
    expect(a[0].action).toEqual({ type: "ajouter_modules", modules: [8] });
    expect(codes(fiche({ modules_autorises: [...DEFAULT_MODULES_BY_TYPE.vtc, 999] }), ctx({ inscriptions: [sessions[1]] }))).toEqual([]);
  });
  it("formation continue : pas d'alerte de session initiale ni de modules de formation initiale ; mauvaise filière signalée", () => {
    const fc = fiche({ type_apprenant: "PA VTC", formation_choisie: "continue-vtc", modules_autorises: [...DEFAULT_MODULES_BY_TYPE["continue-vtc"]], date_debut_formation: "2026-12-23", date_fin_formation: "2026-12-24", date_debut_cours_en_ligne: "2026-12-23", date_fin_cours_en_ligne: "2026-12-24", auth_user_id: "u", date_formation_catalogue: null });
    expect(codes(fc, ctx({ aujourdhui: "2026-12-23", inscriptions: [sessions[3]], mailIdentifiants: true }))).toEqual([]);
    expect(codes(fiche(), ctx({ inscriptions: [sessions[1], sessions[3]] }))).toEqual(["mauvaise_session"]);
  });
  it("même nom, même téléphone et prénom mal orthographié : signalé ; un proche de la famille ne l'est pas", () => {
    const p = (prenom: string, telephone = "0600000001", date_naissance: string | null = null) => ({ nom: "FICTIF", prenom, telephone, date_naissance });
    expect(memePersonneProbable(p("Haythem"), { ...p("hayhem", "+33 6 00 00 00 01"), nom: "fictif" })).toBe(true);
    expect(memePersonneProbable(p("Haythem"), p("Samir"))).toBe(false);
    expect(memePersonneProbable(p("Haythem"), p("Haythem", "0600000002"))).toBe(false);
    expect(memePersonneProbable(p("Haythem", undefined, "1990-01-01"), p("Haythem", undefined, "1995-01-01"))).toBe(false);
    const [a] = detecterAnomalies(fiche(), ctx({ inscriptions: [sessions[1]], doublons: [{ id: "x", nom: "FICTIF", prenom: "Eleve", motif: "telephone" }] }));
    expect(a.cause).toContain("même téléphone");
    expect(a.conseil).toContain("signatures");
  });
  it("doublons : signalés avec leur motif, aucune fusion proposée ; prospects, abandons et fiches terminées sans alerte de session", () => {
    const a = detecterAnomalies(fiche(), ctx({ inscriptions: [sessions[1]], doublons: [{ id: "x", nom: "FICTIF", prenom: "Eleve", motif: "email" }], doublonsInscription: 1 }));
    expect(a.map(x => x.code)).toEqual(["doublon", "doublon"]);
    expect(a.every(x => x.action.type === "aucune")).toBe(true);
    expect(codes(fiche({ statut: "prospect" }), ctx())).toEqual([]);
    expect(codes(fiche({ abandonnee: true }), ctx())).toEqual([]);
    expect(codes(fiche(), ctx({ aujourdhui: "2027-03-01" }))).toEqual([]);
  });
  it("heure de Paris, été comme hiver", () => {
    expect(maintenantParisAnomalies(new Date("2027-01-11T06:00:00Z"))).toEqual({ aujourdhui: "2027-01-11", heureParis: 7 });
    expect(maintenantParisAnomalies(new Date("2027-07-05T06:00:00Z"))).toEqual({ aujourdhui: "2027-07-05", heureParis: 8 });
    expect(maintenantParisAnomalies(new Date("2027-07-04T22:30:00Z"))).toEqual({ aujourdhui: "2027-07-05", heureParis: 0 });
  });
});
