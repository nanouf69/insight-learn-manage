import { describe, it, expect, vi } from "vitest";
import { PDFDocument } from "pdf-lib";

const sessionsFictives = vi.hoisted(() => ({ liste: [] as any[], erreur: false }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: async () => (sessionsFictives.erreur ? { data: null, error: { message: "x" } } : { data: sessionsFictives.liste, error: null }) },
}));
vi.mock("@/assets/tampon-ftransport.png?inline", () => ({ default: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==" }));

import {
  controleDevisVtc, CRENEAU_JOURNEE, CRENEAU_SOIREE, ecartSessionFormule, libelleDatesSession, resoudreFormuleVtc,
} from "@/lib/devis/formuleVtcPresentiel";
import { formationProgramme } from "@/lib/programmeCalendrierDevis";
import { buildProgrammeCalendrierPDF } from "@/lib/pdf/programme-calendrier-devis";
import { buildCanonicalDevisPDF } from "@/lib/pdf/devis-canonical";
import { devisAvecProgramme } from "@/lib/pdf/devisAvecProgramme";

// Données entièrement fictives.
const soir = { id: "soir", nom: "Formation VTC cours du soir - fictive", type_session: "theorique", date_debut: "2031-01-13", date_fin: "2031-01-26", heure_debut: "17:00", heure_fin: "21:00", heures_total: null, lieu: null, types_apprenant: ["VTC"], jours: [] };
const jour = { ...soir, id: "jour", nom: "Session VTC et TAXI - fictive", heure_debut: null, heure_fin: null, types_apprenant: ["VTC", "TAXI"] };

/** Texte d'un PDF jsPDF (flux non compressés) : suffisant pour relire durées et libellés. */
const texte = (doc: any): string => {
  const brut = doc.output() as string;
  return [...brut.matchAll(/\(((?:\\.|[^\\)])*)\)\s*Tj/g)].map((m) => m[1].replace(/\\([()\\])/g, "$1")).join("\n");
};
const programmePdf = (formationId: string, session: any) => {
  const programme = formationProgramme(formationId)!;
  return buildProgrammeCalendrierPDF({ formation: { id: formationId, label: "Formation fictive", designation: "Formation fictive", agrement: "x" }, programme, session, sessions: [soir, jour] as any });
};
const devisPdf = (formationId: string, creneau: string, duree: string) => buildCanonicalDevisPDF({
  numDevis: "DEV-FICTIF", dateDevis: new Date("2030-12-01"), dateValidite: new Date("2031-01-30"),
  client: { prenom: "Test", nom: "FICTIF", email: "fictif@example.invalid" } as any, typeFinancement: "personnel",
  formation: { designation: `Designation ${formationId}`, duree, agrement: "x", type: "vtc", isElearning: false },
  lignes: [{ designation: `Designation ${formationId}`, quantite: 1, prixUnitaire: 1099 }], tvaTaux: 0,
  sessionDate: "Du 13 au 26 janvier 2031", creneau,
} as any);

describe("règle VTC présentiel : Journée 66 h, Soir 46 h", () => {
  it("Jour seul = 66 h", () => {
    const f = resoudreFormuleVtc("vtc_complet", "")!;
    expect([f.formationId, f.soir, f.heures.total, f.creneau, f.corrige]).toEqual(["vtc_complet", false, 66, CRENEAU_JOURNEE, false]);
  });
  it("Jour puis option Soir = parcours Soir 46 h, avec ou sans frais d'examen", () => {
    const f = resoudreFormuleVtc("vtc_complet", CRENEAU_SOIREE)!;
    expect([f.formationId, f.soir, f.heures.theorie, f.heures.pratique, f.heures.total, f.corrige]).toEqual(["vtc_soir", true, 40, 6, 46, true]);
    expect(resoudreFormuleVtc("vtc_complet_examen", CRENEAU_SOIREE)!.formationId).toBe("vtc_soir_examen");
  });
  it("Soir seul = 46 h", () => {
    const f = resoudreFormuleVtc("vtc_soir", "")!;
    expect([f.formationId, f.heures.total, f.creneau, f.corrige]).toEqual(["vtc_soir", 46, CRENEAU_SOIREE, false]);
  });
  it("retour en Journée = 66 h, sans option Soir résiduelle", () => {
    const f = resoudreFormuleVtc("vtc_soir_examen", CRENEAU_JOURNEE)!;
    expect([f.formationId, f.soir, f.heures.total, f.creneau]).toEqual(["vtc_complet_examen", false, 66, CRENEAU_JOURNEE]);
  });
  it("les autres parcours ne sont pas concernés", () => {
    for (const id of ["vtc_elearning", "vtc_elearning_examen", "taxi_presential", "taxi_elearning", "ta_elearning", "va_elearning", "vtc_pratique", "fc_vtc", "fc_taxi", "", null])
      expect(resoudreFormuleVtc(id, CRENEAU_SOIREE)).toBeNull();
  });
  it("contrôle avant génération : mélange ou session incompatible = refus", () => {
    expect(controleDevisVtc("vtc_complet", CRENEAU_SOIREE, "", [])).toMatch(/Soir \(46 h\)/);
    expect(controleDevisVtc("vtc_soir", CRENEAU_SOIREE, "Du 11 au 22 janvier 2031", ["Du 13 au 26 janvier 2031"])).toMatch(/n'est pas une session du soir/);
    expect(controleDevisVtc("vtc_soir", CRENEAU_SOIREE, "Du 13 au 26 janvier 2031", ["Du 13 au 26 janvier 2031"])).toBeNull();
    expect(controleDevisVtc("vtc_soir", CRENEAU_SOIREE, "", [])).toBeNull();
    expect(controleDevisVtc("taxi_presential", CRENEAU_SOIREE, "n'importe", [])).toBeNull();
  });
  it("écarts de session signalés, jamais corrigés", () => {
    expect(ecartSessionFormule(soir, true, 40)).toBeNull();
    expect(ecartSessionFormule(jour, true, 60)).toMatch(/session en journée/);
    expect(ecartSessionFormule(soir, false, 40)).toMatch(/session du soir/);
    expect(ecartSessionFormule(soir, true, 60)).toMatch(/60 h de cours au lieu des 40 h/);
    expect(ecartSessionFormule({ ...soir, heure_debut: "17:20" }, true, 40)).toMatch(/17:20 à 21:00 au lieu de 17:00 à 21:00/);
    expect(ecartSessionFormule({ ...soir, heure_debut: "18:00:00" }, true, 40)).toMatch(/18:00/);
  });
  it("libellé de dates d'une session réelle", () => {
    expect(libelleDatesSession("2031-01-13", "2031-01-26")).toBe("Du 13 au 26 janvier 2031");
    expect(libelleDatesSession("2031-10-27", "2031-11-07")).toBe("Du 27 octobre au 7 novembre 2031");
    expect(libelleDatesSession("2031-12-22", "2032-01-02")).toBeNull();
  });
});

describe("PDF du devis", () => {
  it("option Soir : 46 heures et créneau du soir, jamais 66", () => {
    const t = texte(devisPdf("vtc_soir", CRENEAU_SOIREE, "46 heures"));
    expect(t).toContain("Duree : 46 heures");
    expect(t).toContain("Creneau : Soir");
    expect(t).not.toMatch(/66 heures|Creneau : Journ/);
  });
});

describe("PDF du programme : décompte détaillé", () => {
  it("Soir avec la session du soir : 10 soirées de 4 h = 40 h + 6 h = 46 h, horaires 17:00-21:00", () => {
    const { doc, manquants } = programmePdf("vtc_soir", soir);
    const t = texte(doc);
    expect(t).toContain("40 h"); expect(t).toContain("46 h");
    expect((t.match(/17:00-21:00/g) || []).length).toBe(10);
    expect(t).not.toMatch(/\b66 h\b|\b60 h\b|09:00-12:00 \/ 13:00-16:00\n6 h\n(?!46)/);
    expect(t).toMatch(/Total\n+46 h/);
    expect(manquants.some((m) => /incompatible|Agenda/.test(m))).toBe(false);
  });
  it("Journée avec la session en journée : 60 h + 6 h = 66 h", () => {
    const t = texte(programmePdf("vtc_complet", jour).doc);
    expect(t).toContain("60 h"); expect(t).toMatch(/Total\n+66 h/);
    expect(t).not.toMatch(/17:00-21:00|\b46 h\b/);
  });
  it("Soir sans session : 46 h, calendrier à confirmer", () => {
    const { doc, manquants } = programmePdf("vtc_soir_examen", null);
    const t = texte(doc);
    expect(t).toContain("46 h"); expect(t).not.toMatch(/\b66 h\b/);
    expect(manquants).toContain("Session non sélectionnée");
  });
  it("Soir avec une session en journée restée sélectionnée : écart signalé, aucun calendrier, total non maquillé", () => {
    const { doc, manquants } = programmePdf("vtc_soir", jour);
    const t = texte(doc);
    expect(t).toMatch(/Session incompatible avec la formule/);
    expect(t).toContain("46 h");
    expect(t).not.toMatch(/\b66 h\b|Agenda detaille|Agenda détaillé/);
    expect(manquants.some((m) => /Session incompatible/.test(m))).toBe(true);
  });
  it("Soir avec une session du soir aux horaires différents (17:20) : écart signalé, horaires non recyclés", () => {
    const { doc, manquants } = programmePdf("vtc_soir", { ...soir, heure_debut: "17:20" });
    expect(texte(doc)).not.toMatch(/Agenda d.taill/);
    expect(manquants.join(" ")).toMatch(/17:20/);
  });
  it("TAXI présentiel inchangé : 90 h + 6 h = 96 h", () => {
    const t = texte(programmePdf("taxi_presential", null).doc);
    expect(t).toContain("90 h"); expect(t).toContain("96 h");
  });
});

const octets = (b: Blob) => new Promise<ArrayBuffer>((ok) => { const fr = new FileReader(); fr.onload = () => ok(fr.result as ArrayBuffer); fr.readAsArrayBuffer(b); });

describe("devis + programme fusionnés", () => {
  const formation = (id: string) => ({ id, label: "Formation initiale VTC (fictive)", designation: "x", agrement: "x" });
  it("Soir : seule la session du soir réelle aux mêmes dates est retenue, jamais la session en journée", async () => {
    sessionsFictives.liste = [jour, soir]; sessionsFictives.erreur = false;
    const { blob, programmeInclus } = await devisAvecProgramme(devisPdf("vtc_soir", CRENEAU_SOIREE, "46 heures"), formation("vtc_soir"), "2031-01-13", "2031-01-26");
    expect(programmeInclus).toBe(true);
    const pdf = await PDFDocument.load(await octets(blob));
    expect(pdf.getPageCount()).toBeGreaterThan(2);
    const brut = new TextDecoder("latin1").decode(await octets(blob));
    expect(brut).toContain("Duree : 46 heures");
    expect((brut.match(/\(17:00-21:00\)/g) || []).length).toBe(10);
    expect(brut).not.toMatch(/\(66 h\)|66 heures/);
  });
  it("Soir sans session du soir réelle : aucune session fabriquée à partir des dates", async () => {
    sessionsFictives.liste = [jour];
    const { blob, programmeInclus } = await devisAvecProgramme(devisPdf("vtc_soir", CRENEAU_SOIREE, "46 heures"), formation("vtc_soir"), "2031-01-13", "2031-01-24");
    expect(programmeInclus).toBe(true);
    const brut = new TextDecoder("latin1").decode(await octets(blob));
    expect(brut).toContain("Aucune session r");
    expect(brut).not.toMatch(/\(17:00-21:00\)|\(66 h\)/);
    expect(brut).toContain("(46 h)");
  });
});
