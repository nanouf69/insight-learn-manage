import { assertEquals } from "jsr:@std/assert@1";
import { deciderSessionFC, filiereFCDevis, sessionsFCDeFiliere } from "./sessionFCDevis.ts";

// Données fictives uniquement.
const vtc = { id: "s-vtc", nom: "Formation Continue VTC - 23 et 24 décembre 2026" };
const taxi = { id: "s-taxi", nom: "Formation Continue TAXI - 23 et 24 décembre 2026" };
const initiale = { id: "s-init", nom: "Session VTC - du 23 au 24 décembre 2026" };
const base = { filiere: "vtc" as const, signe: true, datesLues: true, sessionsAuxDates: [initiale, taxi, vtc], occupants: () => [], apprenantId: "a1" };

Deno.test("filière : seuls fc_vtc et fc_taxi sont de la formation continue", () => {
  assertEquals([filiereFCDevis("fc_vtc"), filiereFCDevis("fc_taxi"), filiereFCDevis("vtc_complet"), filiereFCDevis(null)], ["vtc", "taxi", null, null]);
  assertEquals(sessionsFCDeFiliere([initiale, taxi, vtc], "taxi").map(s => s.id), ["s-taxi"]);
});

Deno.test("devis seul (non signé) : visible comme devis, aucune place prise", () => {
  assertEquals(deciderSessionFC({ ...base, signe: false }), { inscrire: null, suivi: "devis non signé : aucune inscription en session" });
});

Deno.test("devis signé : inscrit dans la session de formation continue de la filière, jamais dans la session initiale aux mêmes dates", () => {
  assertEquals(deciderSessionFC(base).inscrire?.id, "s-vtc");
  assertEquals(deciderSessionFC({ ...base, filiere: "taxi" }).inscrire?.id, "s-taxi");
});

Deno.test("déjà inscrit, session complète, absente, en double, sans date ou illisible : aucun ajout, suivi explicite", () => {
  assertEquals(deciderSessionFC({ ...base, occupants: () => [{ apprenant_id: "a1" }] }), { inscrire: null, suivi: `déjà inscrit dans « ${vtc.nom} »` });
  const plein = Array.from({ length: 16 }, (_, i) => ({ apprenant_id: `x${i}` }));
  assertEquals(deciderSessionFC({ ...base, occupants: () => plein }).suivi.includes("complète (16/16)"), true);
  assertEquals(deciderSessionFC({ ...base, occupants: () => [...plein.slice(1), { apprenant_id: "w", liste_attente: true }] }).inscrire?.id, "s-vtc");
  assertEquals(deciderSessionFC({ ...base, sessionsAuxDates: [initiale] }).inscrire, null);
  assertEquals(deciderSessionFC({ ...base, sessionsAuxDates: [vtc, { ...vtc, id: "bis" }] }).inscrire, null);
  assertEquals(deciderSessionFC({ ...base, datesLues: false }).inscrire, null);
  assertEquals(deciderSessionFC({ ...base, lectureImpossible: true }).inscrire, null);
});
