import { assertEquals } from "jsr:@std/assert@1";
import { cleValide, envoyerAvecCle, type DepotNotifications, type LigneNotification } from "./notification.ts";

/** Dépôt en mémoire et transport simulé : aucun mail réel, aucune base. */
function banc() {
  const lignes = new Map<string, LigneNotification>();
  const envois: string[] = [];
  let trace: "envoye" | "echec" | "aucune" = "aucune";
  let horloge = Date.parse("2026-12-19T09:00:00Z");
  const depot: DepotNotifications = {
    reserver: (l) => {
      if (lignes.has(l.cle)) return Promise.resolve(null);
      const iso = new Date(horloge).toISOString();
      const n: LigneNotification = { ...l, statut: "en_cours", tentatives: 1, erreur: null, cree_le: iso, maj_le: iso };
      lignes.set(l.cle, n); return Promise.resolve({ ...n });
    },
    lire: (c) => Promise.resolve(lignes.has(c) ? { ...lignes.get(c)! } : null),
    basculer: (c, a, v) => {
      const l = lignes.get(c)!;
      if (l.statut !== a.statut || l.tentatives !== a.tentatives) return Promise.resolve(false);
      lignes.set(c, { ...l, ...v, maj_le: new Date(horloge).toISOString() }); return Promise.resolve(true);
    },
    traceEnvoi: () => Promise.resolve(trace),
  };
  return { lignes, envois, depot, avancer: (ms: number) => { horloge += ms; }, maintenant: () => horloge, tracer: (t: typeof trace) => { trace = t; },
    ok: (dest: string) => () => { envois.push(dest); return Promise.resolve("accuse"); },
    ko: (msg: string) => () => Promise.reject(new Error(msg)) };
}
const cle = (n: number) => `bienvenue:00000000-0000-4000-8000-00000000000${n}`;

for (const filiere of ["vtc", "taxi"]) {
  const p = { cle: cle(1), apprenantId: null, destinataire: `eleve-${filiere}@exemple.invalid`, sujet: `Bienvenue FC ${filiere}` };

  Deno.test(`${filiere} : succès, puis nouvelle demande = aucun second mail`, async () => {
    const b = banc();
    assertEquals((await envoyerAvecCle(p, b.depot, b.ok(p.destinataire), b.maintenant)).statut, "envoye");
    assertEquals((await envoyerAvecCle(p, b.depot, b.ok(p.destinataire), b.maintenant)).statut, "deja_envoye");
    assertEquals(b.envois.length, 1);
  });

  Deno.test(`${filiere} : deux clics simultanés = un seul mail`, async () => {
    const b = banc();
    const r = await Promise.all([envoyerAvecCle(p, b.depot, b.ok(p.destinataire), b.maintenant), envoyerAvecCle(p, b.depot, b.ok(p.destinataire), b.maintenant)]);
    assertEquals(b.envois.length, 1);
    assertEquals(r.map(x => x.statut).sort(), ["en_cours", "envoye"]);
  });

  Deno.test(`${filiere} : échec confirmé du fournisseur, puis reprise ciblée = un mail`, async () => {
    const b = banc();
    assertEquals((await envoyerAvecCle(p, b.depot, b.ko("Échec envoi email (422): refusé"), b.maintenant)).statut, "echec");
    assertEquals(b.lignes.get(p.cle)!.statut, "echec");
    assertEquals((await envoyerAvecCle(p, b.depot, b.ok(p.destinataire), b.maintenant)).statut, "envoye");
    assertEquals(b.lignes.get(p.cle)!.tentatives, 2);
    assertEquals(b.envois.length, 1);
  });

  Deno.test(`${filiere} : délai réseau = inconnu ; sans trace, aucune reprise automatique ; reprise confirmée = un envoi`, async () => {
    const b = banc();
    assertEquals((await envoyerAvecCle(p, b.depot, b.ko("fetch failed: timeout"), b.maintenant)).statut, "inconnu");
    assertEquals((await envoyerAvecCle(p, b.depot, b.ok(p.destinataire), b.maintenant)).statut, "inconnu");
    assertEquals(b.envois.length, 0);
    assertEquals((await envoyerAvecCle({ ...p, reprise: true }, b.depot, b.ok(p.destinataire), b.maintenant)).statut, "envoye");
    assertEquals(b.envois.length, 1);
  });

  Deno.test(`${filiere} : délai réseau mais mail retrouvé au journal des envois = déjà envoyé, même avec reprise demandée`, async () => {
    const b = banc();
    await envoyerAvecCle(p, b.depot, b.ko("network timeout"), b.maintenant);
    b.tracer("envoye");
    assertEquals((await envoyerAvecCle({ ...p, reprise: true }, b.depot, b.ok(p.destinataire), b.maintenant)).statut, "deja_envoye");
    assertEquals(b.envois.length, 0);
    assertEquals(b.lignes.get(p.cle)!.statut, "envoye");
  });

  Deno.test(`${filiere} : fonction coupée en plein envoi = « en cours » 2 minutes, puis inconnu`, async () => {
    const b = banc();
    await b.depot.reserver({ cle: p.cle, apprenant_id: null, nature: "bienvenue", destinataire: p.destinataire, sujet: p.sujet });
    assertEquals((await envoyerAvecCle(p, b.depot, b.ok(p.destinataire), b.maintenant)).statut, "en_cours");
    b.avancer(3 * 60 * 1000);
    assertEquals((await envoyerAvecCle(p, b.depot, b.ok(p.destinataire), b.maintenant)).statut, "inconnu");
    assertEquals(b.envois.length, 0);
  });

  Deno.test(`${filiere} : deux élèves distincts = deux clés, deux mails`, async () => {
    const b = banc();
    await envoyerAvecCle(p, b.depot, b.ok("a"), b.maintenant);
    await envoyerAvecCle({ ...p, cle: cle(2) }, b.depot, b.ok("b"), b.maintenant);
    assertEquals(b.envois, ["a", "b"]);
  });
}

Deno.test("clé : format imposé", () => {
  assertEquals(cleValide(cle(1)), true);
  assertEquals(cleValide("bienvenue:abc"), false);
  assertEquals(cleValide(42), false);
});
