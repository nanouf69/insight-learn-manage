import { assertEquals } from "jsr:@std/assert@1";
import { traiter, composer, type Deps } from "./core.ts";

const modele = { subject_template: "Questionnaire de satisfaction — Formation {{formation}}", body_template: "Bonjour {{prenom}},\nhttps://x.fr/cours" };
function fausses(opts: { reservation?: boolean; erreur?: Error }) {
  const appels: string[] = [];
  let reserve = opts.reservation ?? true;
  const deps: Deps = {
    async reclamer() { if (!reserve) return null; reserve = false; return { destinataire: "a@b.fr", prenom: "Léa<", nom: "X", formation: "VTC" }; },
    async modele() { return modele; },
    async envoyer() { appels.push("envoyer"); if (opts.erreur) throw opts.erreur; return "acc"; },
    async historiser() { appels.push("historiser"); },
    async conclure(_i, s) { appels.push("conclure:" + s); },
  };
  return { deps, appels };
}

Deno.test("envoi réussi : un seul envoi même si appelé deux fois", async () => {
  const { deps, appels } = fausses({});
  assertEquals(await traiter(deps, "1"), "envoye");
  assertEquals(await traiter(deps, "1"), "ignore");
  assertEquals(appels, ["envoyer", "conclure:envoye", "historiser"]);
});
Deno.test("refus fournisseur : échec, jamais marqué envoyé ni historisé", async () => {
  const { deps, appels } = fausses({ erreur: new Error("Échec envoi email (422): x") });
  assertEquals(await traiter(deps, "1"), "echec");
  assertEquals(appels, ["envoyer", "conclure:echec"]);
});
Deno.test("coupure réseau : indéterminé, non rejoué", async () => {
  const { deps, appels } = fausses({ erreur: new TypeError("network") });
  assertEquals(await traiter(deps, "1"), "indetermine");
  assertEquals(appels, ["envoyer", "conclure:indetermine"]);
});
Deno.test("non réservé (exclu/déjà envoyé) : aucun envoi", async () => {
  const { deps, appels } = fausses({ reservation: false });
  assertEquals(await traiter(deps, "1"), "ignore");
  assertEquals(appels, []);
});
Deno.test("modèle : prénom échappé, lien conservé", () => {
  const c = composer(modele, { destinataire: "a@b.fr", prenom: "Léa<", nom: "X", formation: "TAXI" });
  assertEquals(c.subject, "Questionnaire de satisfaction — Formation TAXI");
  assertEquals(c.html, 'Bonjour Léa&lt;,<br><a href="https://x.fr/cours">https://x.fr/cours</a>');
});
