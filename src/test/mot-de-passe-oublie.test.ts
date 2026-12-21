import { describe, expect, it } from "vitest";
import { demanderLienOubli, type CompteOubli, type DepsOubli } from "../../supabase/functions/_shared/motDePasseOublie";
import { refusLienTropRecent } from "../../supabase/functions/_shared/credential-secrets";

function banc(compte: CompteOubli | null) {
  const mails: { email: string; lien: string }[] = [];
  const deps: DepsOubli = {
    async compte() { return compte; },
    async lien(email) { return `https://srv.invalid/lien?pour=${email}`; },
    async envoyer(email, lien) { mails.push({ email, lien }); },
    tropRecent: (d) => refusLienTropRecent(d, new Date("2026-12-21T18:00:00Z")),
  };
  return { deps, mails };
}
const compte: CompteOubli = { id: "u", email: "eleve@exemple.fr", bloque: false, dernierLien: null };

describe("« Mot de passe oublié » : lien de 48 heures envoyé par l'application", () => {
  it("compte actif : un mail part à l'adresse du compte", async () => {
    const { deps, mails } = banc(compte);
    expect(await demanderLienOubli(deps, "  ELEVE@exemple.fr ")).toBe("envoye");
    expect(mails).toEqual([{ email: "eleve@exemple.fr", lien: "https://srv.invalid/lien?pour=eleve@exemple.fr" }]);
  });
  it("aucun mail : adresse invalide, compte inconnu, compte désactivé, lien parti il y a moins de 2 minutes", async () => {
    const cas: [CompteOubli | null, unknown, string][] = [
      [compte, "pas-une-adresse", "adresse_invalide"],
      [compte, 42, "adresse_invalide"],
      [null, "inconnu@exemple.fr", "sans_compte"],
      [{ ...compte, bloque: true }, "eleve@exemple.fr", "compte_bloque"],
      [{ ...compte, dernierLien: "2026-12-21T17:59:00Z" }, "eleve@exemple.fr", "deja_envoye"],
    ];
    for (const [c, saisie, attendu] of cas) {
      const { deps, mails } = banc(c);
      expect(await demanderLienOubli(deps, saisie)).toBe(attendu);
      expect(mails).toHaveLength(0);
    }
  });
});
