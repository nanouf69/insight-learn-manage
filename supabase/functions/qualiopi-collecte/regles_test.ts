import { assertEquals, assertNotEquals } from "jsr:@std/assert@1";
import { canonique, estConvocation, estRelance, journeesEmargement, prochainStatutEchec, scriptsPrincipaux, sha256Hex } from "./regles.ts";

Deno.test("empreinte stable quel que soit l'ordre des champs", async () => {
  assertEquals(await sha256Hex(canonique({ a: 1, b: [2, { c: 3 }] })), await sha256Hex(canonique({ b: [2, { c: 3 }], a: 1 })));
  assertNotEquals(await sha256Hex(canonique({ a: 1 })), await sha256Hex(canonique({ a: 2 })));
});
Deno.test("classement convocation / relance", () => {
  assertEquals(estConvocation("Votre convocation"), true);
  assertEquals(estRelance("Rappel de votre convocation"), false);
  assertEquals(estRelance("Relance modules"), true);
});
Deno.test("journée du jour jamais figée", () => {
  assertEquals(journeesEmargement([{ date_emargement: "2026-12-01" }, { date_emargement: "2026-12-01" }, { date_emargement: "2026-12-03" }], "2026-12-03"), [{ jour: "2026-12-01", n: 2 }]);
});
Deno.test("reprise bornée", () => {
  assertEquals(prochainStatutEchec(0), "a_traiter");
  assertEquals(prochainStatutEchec(4), "echec");
});
Deno.test("scripts du site", () => {
  assertEquals(scriptsPrincipaux('<script type="module" crossorigin src="/assets/index-AbC.js"></script>'), ["/assets/index-AbC.js"]);
});
