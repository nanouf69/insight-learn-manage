import { assertEquals } from "jsr:@std/assert@1";
import { dateCivileValide, jourParis, PHRASE_CONFIRMATION, selectionner, traiter, type Deps, type Eligible } from "./core.ts";

// Données entièrement fictives ; aucun réseau, transport d'envoi simulé.
const periodes = [{ planning_start_date: "2026-11-23", planning_end_date: "2026-12-19", excluded_days: ["2026-12-13"], extra_days: [] }];
const a = (id: string, extra = {}) => ({ id, nom: "Nom" + id, prenom: "P", email: `${id}@exemple.test`, deleted_at: null, ...extra });
const r = (apprenant_id: string, date_choisie: unknown, extra = {}) => ({ apprenant_id, date_choisie, type_formation: "vtc", creneau: "journee", ...extra });
const midi = new Date("2026-12-09T11:00:00Z");
const motifs = (s: { ecartes: { motif: string }[] }) => s.ecartes.map((e) => e.motif).sort();
const sel = (reservations: unknown[], apprenants = [a("a1"), a("a2"), a("a3")], extra = {}) =>
  selectionner({ reservations: reservations as never, apprenants, periodes, dejaEnvoyes: new Set(), maintenant: midi, ...extra });

Deno.test("jour de Paris : limites de minuit, hiver et été", () => {
  assertEquals(jourParis(new Date("2026-12-09T22:59:59Z")), "2026-12-09"); // 23:59:59 à Paris
  assertEquals(jourParis(new Date("2026-12-09T23:00:00Z")), "2026-12-10"); // 00:00 à Paris, encore le 9 en UTC
  assertEquals(jourParis(new Date("2026-07-01T21:59:59Z")), "2026-07-01");
  assertEquals(jourParis(new Date("2026-07-01T22:00:00Z")), "2026-07-02");
});

Deno.test("dates passées et jour même écartés, futur confirmé retenu", () => {
  const s = sel([r("a1", "2026-12-03"), r("a2", "2026-12-09"), r("a3", "2026-12-10")]);
  assertEquals(s.eligibles.map((e) => e.apprenant_id), ["a3"]);
  assertEquals(motifs(s), ["date_passee", "jour_meme"]);
  assertEquals(s.eligibles[0].sujet, "✅ Confirmation formation pratique VTC - jeudi 10 décembre 2026");
});

Deno.test("limite Paris : le lendemain UTC est déjà « aujourd'hui » à Paris après 23 h UTC", () => {
  const tard = new Date("2026-12-09T23:30:00Z"); // 10/12 00:30 à Paris
  const s = sel([r("a1", "2026-12-10"), r("a2", "2026-12-11")], undefined, { maintenant: tard });
  assertEquals(s.eligibles.map((e) => e.date), ["2026-12-11"]);
  assertEquals(motifs(s), ["jour_meme"]);
});

Deno.test("dates invalides ou ambiguës refusées", () => {
  for (const d of ["2026-02-31", "10/12/2026", "2026-12-10T09:00:00Z", "2026-1-5", "", null, undefined, 20261210, "1999-01-01"]) {
    assertEquals(dateCivileValide(d), false, String(d));
  }
  const s = sel([r("a1", "2026-02-31"), r("a2", "12/10/2026"), r("a3", null)]);
  assertEquals(s.eligibles.length, 0);
  assertEquals(motifs(s), ["date_invalide", "date_invalide", "date_invalide"]);
});

Deno.test("journée annulée, hors planning ou contradictoire : aucun envoi", () => {
  assertEquals(motifs(sel([r("a1", "2026-12-13")])), ["creneau_annule"]);
  assertEquals(motifs(sel([r("a1", "2027-01-20")])), ["statut_non_attestable"]);
  const s = sel([r("a1", "2026-12-13")], undefined, { periodes: [...periodes, { planning_start_date: "2026-12-10", planning_end_date: "2026-12-15", excluded_days: [], extra_days: [] }] });
  assertEquals(motifs(s), ["statut_contradictoire"]);
  assertEquals(motifs(sel([r("a1", "2026-12-10")], undefined, { periodes: [] })), ["statut_non_attestable"]);
});

Deno.test("formation, créneau, dossier ou e-mail non attestables refusés", () => {
  const s = sel(
    [r("a1", "2026-12-10", { type_formation: "moto" }), r("a2", "2026-12-10", { creneau: "soir" }), r("a3", "2026-12-10"), r("zz", "2026-12-10"), r("a4", "2026-12-10")],
    [a("a1"), a("a2"), a("a3", { deleted_at: "2026-11-01T00:00:00Z" }), a("a4", { email: "pas-un-mail" })],
  );
  assertEquals(s.eligibles.length, 0);
  assertEquals(motifs(s), ["creneau_inconnu", "dossier_introuvable", "dossier_supprime", "email_invalide", "formation_inconnue"]);
});

Deno.test("doublons : une seule confirmation par élève + formation + créneau ; créneaux contradictoires tous écartés", () => {
  const s = sel([r("a1", "2026-12-10"), r("a1", "2026-12-10"), r("a2", "2026-12-10"), r("a2", "2026-12-11"), r("a3", "2026-12-10"), r("a3", "2026-12-10", { creneau: "matin" })]);
  assertEquals(s.eligibles.map((e) => e.apprenant_id), ["a1"]);
  assertEquals(motifs(s), ["creneaux_contradictoires", "creneaux_contradictoires", "creneaux_contradictoires", "creneaux_contradictoires", "doublon"]);
});

Deno.test("confirmation déjà enregistrée dans l'historique : pas de second envoi", () => {
  const s = sel([r("a1", "2026-12-10")], undefined, { dejaEnvoyes: new Set(["a1|✅ Confirmation formation pratique VTC - jeudi 10 décembre 2026"]) });
  assertEquals(s.eligibles.length, 0);
  assertEquals(motifs(s), ["deja_envoye"]);
});

function faux(reservations: unknown[]) {
  const envois: Eligible[] = []; const traces = new Set<string>();
  const deps: Deps = {
    maintenant: () => midi,
    lire: () => Promise.resolve({ reservations: reservations as never, apprenants: [a("a1"), a("a2"), a("a3")], periodes, dejaEnvoyes: new Set(traces) }),
    dejaEnvoye: (id, sujet) => Promise.resolve(traces.has(`${id}|${sujet}`)),
    envoyer: (e) => { envois.push(e); return Promise.resolve({ success: true }); },
    journaliser: (e) => { traces.add(`${e.apprenant_id}|${e.sujet}`); return Promise.resolve(); },
  };
  return { deps, envois, traces };
}
const lot = [r("a1", "2026-12-03"), r("a2", "2026-12-10"), r("a3", "2026-12-11", { type_formation: "taxi" })];

Deno.test("aperçu : aucun envoi, aucune trace, même avec l'envoi activé", async () => {
  const f = faux(lot);
  for (const d of [{}, { mode: "apercu" }]) {
    const rep = await traiter(d, f.deps, true);
    assertEquals([rep.status, rep.corps.a_envoyer, rep.corps.envoye], [200, 2, 0]);
    assertEquals((rep.corps.motifs as Record<string, number>).date_passee, 1);
  }
  assertEquals([f.envois.length, f.traces.size], [0, 0]);
});

Deno.test("envoi désactivé par défaut : refus même avec jeton et phrase corrects", async () => {
  const f = faux(lot);
  const ap = await traiter({}, f.deps, false);
  const rep = await traiter({ mode: "envoyer", jeton: ap.corps.jeton, confirmation: PHRASE_CONFIRMATION }, f.deps, false);
  assertEquals([rep.status, rep.corps.code, f.envois.length], [409, "envoi_desactive", 0]);
});

Deno.test("envoi activé : confirmation explicite obligatoire, aperçu périmé refusé", async () => {
  const f = faux(lot);
  const ap = await traiter({}, f.deps, true);
  assertEquals((await traiter({ mode: "envoyer" }, f.deps, true)).corps.code, "confirmation_requise");
  assertEquals((await traiter({ mode: "envoyer", jeton: ap.corps.jeton, confirmation: "oui" }, f.deps, true)).corps.code, "confirmation_requise");
  assertEquals((await traiter({ mode: "envoyer", jeton: "0".repeat(64), confirmation: PHRASE_CONFIRMATION }, f.deps, true)).corps.code, "apercu_perime");
  assertEquals((await traiter({ mode: "autre" }, f.deps, true)).status, 400);
  assertEquals(f.envois.length, 0);
});

Deno.test("envoi confirmé (transport simulé) : seuls les futurs confirmés, puis clic répété sans second envoi", async () => {
  const f = faux(lot);
  const ap = await traiter({}, f.deps, true);
  const demande = { mode: "envoyer", jeton: ap.corps.jeton, confirmation: PHRASE_CONFIRMATION };
  const rep = await traiter(demande, f.deps, true);
  assertEquals([rep.status, rep.corps.envoye], [200, 2]);
  assertEquals(f.envois.map((e) => `${e.apprenant_id} ${e.date}`), ["a2 2026-12-10", "a3 2026-12-11"]);
  const second = await traiter(demande, f.deps, true); // même clic rejoué
  assertEquals([second.status, second.corps.code, f.envois.length], [409, "apercu_perime", 2]);
  assertEquals((await traiter({}, f.deps, true)).corps.a_envoyer, 0);
});

Deno.test("clic simultané : la relecture de l'historique avant chaque envoi bloque le doublon", async () => {
  const f = faux(lot);
  const ap = await traiter({}, f.deps, true);
  f.traces.add("a2|✅ Confirmation formation pratique VTC - jeudi 10 décembre 2026"); // autre onglet, après la lecture
  const lire = f.deps.lire; const figee = await lire();
  figee.dejaEnvoyes.clear();
  f.deps.lire = () => Promise.resolve(figee);
  const rep = await traiter({ mode: "envoyer", jeton: ap.corps.jeton, confirmation: PHRASE_CONFIRMATION }, f.deps, true);
  assertEquals(rep.corps.envoye, 1);
  assertEquals(f.envois.map((e) => e.apprenant_id), ["a3"]);
});

Deno.test("résultat d'envoi inconnu : arrêt du lot, rien rejoué", async () => {
  const f = faux(lot);
  const ap = await traiter({}, f.deps, true);
  let appels = 0;
  f.deps.envoyer = () => { appels++; return Promise.reject(new Error("coupure")); };
  const rep = await traiter({ mode: "envoyer", jeton: ap.corps.jeton, confirmation: PHRASE_CONFIRMATION }, f.deps, true);
  assertEquals([rep.status, rep.corps.code, rep.corps.envoye, appels], [502, "resultat_inconnu", 0, 1]);
});

Deno.test("lecture en erreur : aucune réponse partielle, aucun envoi", async () => {
  const f = faux(lot);
  f.deps.lire = () => Promise.reject(new Error("lecture_impossible"));
  let leve = false;
  try { await traiter({ mode: "envoyer" }, f.deps, true); } catch { leve = true; }
  assertEquals([leve, f.envois.length], [true, 0]);
});
