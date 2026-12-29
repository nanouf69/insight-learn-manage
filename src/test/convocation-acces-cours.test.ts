import { describe, it, expect } from "vitest";
import { calculerAccesCours } from "@/lib/accesCoursFenetre";
import { construireConvocationHtml, estSiteLyonGenas, texteAccesCours, TEXTE_STATIONNEMENT } from "@/lib/convocationFormation";

const at = (d: string) => new Date(`${d}T09:00:00`);
const elearning = { type_apprenant: "vtc-e", date_debut_cours_en_ligne: "2026-11-02", date_fin_cours_en_ligne: "2027-01-31" };
const pres = { type_apprenant: "vtc", date_debut_formation: "2026-11-02", date_fin_formation: "2026-11-27" };

describe("accès aux cours selon les dates de la plateforme", () => {
  it("prolongation Nesar : 31 octobre + deux semaines ouvre jusqu'au 14 novembre inclus, pas le 15", () => {
    const ancienneFin = new Date("2026-10-31T12:00:00");
    ancienneFin.setDate(ancienneFin.getDate() + 14);
    expect([ancienneFin.getFullYear(), ancienneFin.getMonth() + 1, ancienneFin.getDate()]).toEqual([2026, 11, 14]);
    const a = {
      type_apprenant: "vtc",
      date_debut_formation: "2026-09-14",
      date_fin_formation: "2026-10-31",
      date_debut_cours_en_ligne: "2026-09-14",
      date_fin_cours_en_ligne: "2026-11-14",
    };
    const snapshot = { ...a };
    const acces = (date: string) => calculerAccesCours({ apprenant: a, isFC: false, isPresentiel: true, maintenant: new Date(date) });
    expect(acces("2026-11-02T09:00:00").autorise).toBe(true);
    expect(acces("2026-11-14T23:59:59").autorise).toBe(true);
    expect(acces("2026-11-15T00:00:00").autorise).toBe(false);
    expect(a).toEqual(snapshot);
  });
  it("e-learning : fermé avant le début, ouvert pendant, fermé après la fin", () => {
    expect(calculerAccesCours({ apprenant: elearning, isFC: false, isPresentiel: false, maintenant: at("2026-11-01") }).statut).toBe("avant");
    expect(calculerAccesCours({ apprenant: elearning, isFC: false, isPresentiel: false, maintenant: at("2026-11-02") }).autorise).toBe(true);
    expect(calculerAccesCours({ apprenant: elearning, isFC: false, isPresentiel: false, maintenant: at("2027-01-31") }).autorise).toBe(true);
    expect(calculerAccesCours({ apprenant: elearning, isFC: false, isPresentiel: false, maintenant: at("2027-02-01") }).statut).toBe("apres");
  });
  it("présentiel : fermé la veille (jamais J-1), ouvert le 1er jour, fermé après la fin", () => {
    expect(calculerAccesCours({ apprenant: pres, isFC: false, isPresentiel: true, maintenant: at("2026-11-01") }).autorise).toBe(false);
    expect(calculerAccesCours({ apprenant: pres, isFC: false, isPresentiel: true, maintenant: at("2026-11-02") }).autorise).toBe(true);
    expect(calculerAccesCours({ apprenant: pres, isFC: false, isPresentiel: true, maintenant: at("2026-11-28") }).statut).toBe("apres");
  });
  it("date manquante : aucun accès automatique", () => {
    const r = calculerAccesCours({ apprenant: { type_apprenant: "vtc-e" }, isFC: false, isPresentiel: false, maintenant: at("2026-11-05") });
    expect(r.statut).toBe("manquant");
    expect(r.autorise).toBe(false);
    expect(calculerAccesCours({ apprenant: { type_apprenant: "vtc-e", date_debut_cours_en_ligne: "2026-11-02" }, isFC: false, isPresentiel: false, maintenant: at("2026-11-05") }).autorise).toBe(false);
  });
  it("ne modifie pas les dates de l'élève", () => {
    const a = { ...elearning };
    calculerAccesCours({ apprenant: a, isFC: false, isPresentiel: false, maintenant: at("2026-12-01") });
    expect(a).toEqual(elearning);
  });
  it("ancienne période terminée + nouvelle session à venir : annonce la nouvelle session, jamais « terminée »", () => {
    const a = { type_apprenant: "vtc", date_debut_cours_en_ligne: "2026-09-18", date_fin_cours_en_ligne: "2026-09-30" };
    const session = { date_debut: "2027-01-04", date_fin: "2027-01-25" };
    const avant = calculerAccesCours({ apprenant: a, isFC: false, isPresentiel: true, fenetreSession: session, maintenant: at("2026-12-29") });
    expect(avant.statut).toBe("avant");
    expect(avant.autorise).toBe(false);
    expect(texteAccesCours(avant)).toBe("Vos cours seront accessibles à partir du 4 janvier 2027 et jusqu'au 25 janvier 2027.");
    const pendant = calculerAccesCours({ apprenant: a, isFC: false, isPresentiel: true, fenetreSession: session, maintenant: at("2027-01-04") });
    expect(pendant.statut).toBe("pendant");
    expect(pendant.autorise).toBe(true);
    expect(texteAccesCours(pendant)).toBe("Vos cours sont accessibles depuis le 4 janvier 2027 et jusqu'au 25 janvier 2027.");
  });
});

describe("convocation", () => {
  const acces = calculerAccesCours({ apprenant: elearning, isFC: false, isPresentiel: false, maintenant: at("2026-10-21") });
  it("phrase d'accès avant / pendant / terminée / manquante", () => {
    expect(texteAccesCours(acces)).toBe("Vos cours seront accessibles à partir du 2 novembre 2026 et jusqu'au 31 janvier 2027.");
    expect(texteAccesCours({ ...acces, statut: "pendant" })).toMatch(/^Vos cours sont accessibles depuis le 2 novembre 2026/);
    expect(texteAccesCours({ ...acces, statut: "apres" })).toMatch(/est terminée/);
    expect(texteAccesCours({ statut: "manquant", debut: null, fin: null, autorise: false })).toMatch(/pas encore définie/);
  });
  it("stationnement avenue des Acacias seulement en présentiel au 86 route de Genas", () => {
    expect(estSiteLyonGenas("86 route de genas 69003 Lyon")).toBe(true);
    expect(estSiteLyonGenas("Rhône – Double Mixte, 10 Avenue Gaston Berger, 69100 Villeurbanne")).toBe(false);
    const base = { intituleFormation: "VTC", acces, corpsModele: "<p>x</p>", dateDebut: "lundi 2 novembre 2026", dateFin: "vendredi 27 novembre 2026" };
    expect(construireConvocationHtml({ ...base, presentiel: true, lieu: "86 Route de Genas, 69003 Lyon" })).toContain(TEXTE_STATIONNEMENT);
    expect(construireConvocationHtml({ ...base, presentiel: true, lieu: "CMA" })).not.toContain("Acacias");
    expect(construireConvocationHtml({ ...base, presentiel: false, lieu: "86 Route de Genas, 69003 Lyon" })).not.toContain("Acacias");
    const html = construireConvocationHtml({ ...base, presentiel: true, lieu: "86 Route de Genas, 69003 Lyon" });
    expect(html).toContain("86 Route de Genas, 69003 Lyon");
    expect(html).not.toMatch(/gratuit|réservé/i);
    expect(html).toContain("CONVOCATION À LA FORMATION");
  });
});
