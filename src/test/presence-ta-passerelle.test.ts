import { describe, expect, it } from "vitest";
import { calculerTauxPresenceHeures } from "@/components/crm/TauxPresenceSessionsCard";
import { tauxTotalPresence } from "@/lib/tauxTotalPresence";
import { calculateSessionHours } from "@/lib/pdf/attestation-fin-formation";
import { sessionAutreFormation, passerelleTaDansPerimetre, BORNE_PASSERELLE_TA } from "@/lib/sessionHeures";

// Données fictives : aucune fiche réelle.
const IMG = "data:image/png;base64," + "A".repeat(400);
const ins = (id: string, sessions: any) => ({ id: `i-${id}`, session_id: id, liste_attente: false, emargements_exclus: false, sessions: { id, ...sessions } });
const TA = ins("ta", { type_session: "theorique", nom: "Session TAXI et TA - Du 26 octobre au 16 novembre 2026", date_debut: "2026-10-26", date_fin: "2026-11-16", types_apprenant: ["TAXI", "TA"] });
const VTC_SOIR = ins("soir", { type_session: "theorique", nom: "Session VTC cours du soir - Du 11 au 24 mai 2026", date_debut: "2026-05-11", date_fin: "2026-05-24", heure_debut: "17:00", heure_fin: "21:00", types_apprenant: ["VTC"] });
const P1 = ins("p1", { type_session: "pratique_taxi", nom: "Formation pratique TAXI - 11/12/2026", date_debut: "2026-12-11", date_fin: "2026-12-11", heure_debut: "09:00", heure_fin: "16:00", heures_total: 6, types_apprenant: ["TAXI"] });
const P2 = ins("p2", { type_session: "pratique", nom: "Formation pratique TAXI - Ven 11 déc", date_debut: "2026-12-11", date_fin: "2026-12-11", heure_debut: "09:00", heure_fin: "16:00", types_apprenant: [] });
const sig = (date: string, demi_journee: string) => ({ id: `${date}-${demi_journee}`, date_emargement: date, demi_journee, signature_data_url: IMG, absent: false, masque: false });
const semaineTa = ["2026-10-26", "2026-10-27", "2026-10-28", "2026-10-29", "2026-10-30"].flatMap(d => [sig(d, "matin"), sig(d, "apres_midi")]);
const pratique = [sig("2026-12-11", "matin"), sig("2026-12-11", "apres_midi")];
const soirMai = ["2026-05-11", "2026-05-12", "2026-05-13", "2026-05-14", "2026-05-15"].flatMap(d => [sig(d, "soir_1"), sig(d, "soir_2")]);
const calc = (em: any[], inscriptions: any[], filiere = "ta") => calculerTauxPresenceHeures(em, inscriptions, filiere, [], [], [], false, []);

describe("passerelle TA : 30 h de théorie + 6 h de pratique", () => {
  it("deux fiches de session pour la même journée pratique = 6 h prévues, 6 h prouvées = 100 %", () => {
    const r = calc([...semaineTa, ...pratique], [TA, P1, P2]);
    expect(r.session).toMatchObject({ faites: 30, prevues: 30 });
    expect(r.pratique).toMatchObject({ faites: 6, prevues: 6 });
    expect(tauxTotalPresence(r)).toMatchObject({ faites: 36, prevues: 36, pct: 100 });
  });

  it("une ancienne session VTC du même dossier n'entre ni dans les heures prévues ni dans les heures prouvées", () => {
    const r = calc([...soirMai, ...semaineTa, ...pratique], [VTC_SOIR, TA, P1, P2]);
    expect(r.session).toMatchObject({ faites: 30, prevues: 30 });
    expect(tauxTotalPresence(r)).toMatchObject({ faites: 36, prevues: 36, pct: 100 });
    expect(r.autresFormations).toEqual([VTC_SOIR.sessions.nom]);
  });

  it("aucune heure inventée : pratique non signée = 0/6 h, théorie partielle reste partielle", () => {
    const r = calc(semaineTa.slice(0, 6), [TA, P1, P2]);
    expect(r.session).toMatchObject({ faites: 18, prevues: 30 });
    expect(r.pratique).toMatchObject({ faites: 0, prevues: 6 });
    expect(tauxTotalPresence(r)?.pct).toBeCloseTo(50, 5);
  });

  it("deux journées pratiques à des dates différentes restent deux obligations", () => {
    const P3 = ins("p3", { ...P2.sessions, id: "p3", date_debut: "2026-12-14", date_fin: "2026-12-14" });
    expect(calc([], [TA, P1, P3]).pratique.prevues).toBe(12);
  });

  it("périmètre : rien n'est recalculé pour une session TA débutant avant le 1er septembre 2026", () => {
    const TA_MAI = ins("ta-mai", { type_session: "theorique", nom: "Session TA - Du 4 au 25 mai 2026", date_debut: "2026-05-04", date_fin: "2026-05-25", types_apprenant: ["TA"] });
    const PA = ins("pa", { ...P1.sessions, id: "pa", date_debut: "2026-06-12", date_fin: "2026-06-12" });
    const PB = ins("pb", { ...P2.sessions, id: "pb", date_debut: "2026-06-12", date_fin: "2026-06-12" });
    expect(passerelleTaDansPerimetre([VTC_SOIR, TA_MAI], "ta")).toBe(false);
    const r = calc([], [VTC_SOIR, TA_MAI, PA, PB]);
    // Calcul antérieur conservé : ancienne session comptée, journée pratique en double non fusionnée.
    expect(r.session.prevues).toBe(70);
    expect(r.pratique.prevues).toBe(12);
    expect(r.autresFormations).toEqual([]);
  });

  it("périmètre : session du 1er septembre 2026 incluse, autres filières jamais concernées", () => {
    const TA_SEPT = ins("ta-sept", { ...TA.sessions, id: "ta-sept", date_debut: BORNE_PASSERELLE_TA, date_fin: "2026-09-22" });
    expect(passerelleTaDansPerimetre([TA_SEPT], "ta")).toBe(true);
    expect(passerelleTaDansPerimetre([TA_SEPT], "taxi")).toBe(false);
    expect(passerelleTaDansPerimetre([{ ...TA_SEPT, emargements_exclus: true }], "ta")).toBe(false);
    // TAXI et VTC : une journée pratique en double reste comptée comme avant.
    expect(calc([], [TA, P1, P2], "taxi").pratique.prevues).toBe(12);
  });

  it("attestation : pratique en double comptée 6 h pour un TA depuis septembre, inchangée ailleurs", () => {
    const sessions: any[] = [P1.sessions, P2.sessions];
    expect(calculateSessionHours(sessions, "pratique", [], true)).toBe(6);
    expect(calculateSessionHours(sessions, "pratique", [], false)).toBe(12);
    const juin = sessions.map(s => ({ ...s, date_debut: "2026-06-12", date_fin: "2026-06-12" }));
    expect(calculateSessionHours(juin, "pratique", [], true)).toBe(12);
  });

  it("la règle ne touche que le TA et jamais une session TAXI/TA ou de filière inconnue", () => {
    expect(sessionAutreFormation(VTC_SOIR.sessions, "ta")).toBe(true);
    expect(sessionAutreFormation(VTC_SOIR.sessions, "taxi")).toBe(false);
    expect(sessionAutreFormation(VTC_SOIR.sessions, "vtc")).toBe(false);
    expect(sessionAutreFormation(TA.sessions, "ta")).toBe(false);
    expect(sessionAutreFormation({ type_session: "theorique", nom: "Session du 3 mars", types_apprenant: [] }, "ta")).toBe(false);
    expect(sessionAutreFormation({ type_session: "theorique", nom: "Session VTC et TAXI", types_apprenant: ["VTC", "TAXI"] }, "ta")).toBe(false);
    // TAXI inscrit aussi dans une session VTC et TAXI : inchangé.
    expect(calc([], [VTC_SOIR, TA], "taxi").session.prevues).toBe(130);
  });
});
