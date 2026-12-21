import { describe, expect, it } from "vitest";
import {
  DUREE_LIEN_MOT_DE_PASSE_MINUTES, creerLien, ouvrirLien, pageRefus, type DepotLiens, type LigneLien,
} from "../../supabase/functions/_shared/lienMotDePasse";
import { COMPTE_DESACTIVE_SANS_LIEN, dureeLienLisible, generateSetPasswordLink, redactForHistory, setPasswordBlock } from "../../supabase/functions/_shared/credential-secrets";

function depotMemoire() {
  const lignes: (LigneLien & { jeton_hash: string })[] = [];
  const depot: DepotLiens = {
    async inserer(l) { lignes.push({ id: String(lignes.length + 1), utilise_le: null, ...l }); },
    async parEmpreinte(h) { return lignes.find((l) => l.jeton_hash === h) ?? null; },
    async reserver(id, iso) {
      const l = lignes.find((x) => x.id === id)!;
      if (l.utilise_le || Date.parse(l.expire_le) <= Date.parse(iso)) return false;
      l.utilise_le = iso; return true;
    },
    async liberer(id) { lignes.find((x) => x.id === id)!.utilise_le = null; },
  };
  return { depot, lignes };
}
const t0 = new Date("2026-12-21T17:00:00Z");
const apres = (h: number) => new Date(t0.getTime() + h * 3600_000);
const jetonDe = (url: string) => new URL(url).searchParams.get("token");
const fabrique = async (id: string) => `https://auth.invalid/verify?u=${id}`;

describe("Lien « Définir mon mot de passe » : valable 48 heures", () => {
  it("le mail annonce 48 heures", () => {
    expect(DUREE_LIEN_MOT_DE_PASSE_MINUTES).toBe(2880);
    expect(dureeLienLisible()).toBe("48 heures");
    expect(setPasswordBlock("a@exemple.fr", "https://x.invalid")).toContain("valable 48 heures");
  });
  it("fonctionne encore 47 h 59 après l'envoi, plus après 48 h", async () => {
    const { depot } = depotMemoire();
    const a = await creerLien(depot, "https://srv.invalid", "u1", "A@Exemple.fr", t0);
    expect(await ouvrirLien(depot, jetonDe(a), fabrique, new Date(apres(48).getTime() - 60_000))).toEqual({ ok: true, url: "https://auth.invalid/verify?u=u1" });
    const b = await creerLien(depot, "https://srv.invalid", "u1", "a@exemple.fr", t0);
    expect(await ouvrirLien(depot, jetonDe(b), fabrique, apres(48))).toEqual({ ok: false, motif: "expire" });
  });
  it("ne fonctionne qu'une seule fois, même en double clic", async () => {
    const { depot } = depotMemoire();
    const j = jetonDe(await creerLien(depot, "https://srv.invalid", "u1", "a@exemple.fr", t0));
    const [x, y] = await Promise.all([ouvrirLien(depot, j, fabrique, apres(1)), ouvrirLien(depot, j, fabrique, apres(1))]);
    expect([x.ok, y.ok].sort()).toEqual([false, true]);
    expect(await ouvrirLien(depot, j, fabrique, apres(2))).toEqual({ ok: false, motif: "deja_utilise" });
  });
  it("un nouveau mail n'annule pas le lien du mail précédent", async () => {
    const { depot } = depotMemoire();
    const premier = jetonDe(await creerLien(depot, "https://srv.invalid", "u1", "a@exemple.fr", t0));
    await creerLien(depot, "https://srv.invalid", "u1", "a@exemple.fr", apres(0.1));
    expect((await ouvrirLien(depot, premier, fabrique, apres(3))).ok).toBe(true);
  });
  it("jeton inconnu ou mal formé refusé ; seule l'empreinte est conservée", async () => {
    const { depot, lignes } = depotMemoire();
    const j = jetonDe(await creerLien(depot, "https://srv.invalid", "u1", "a@exemple.fr", t0))!;
    expect(JSON.stringify(lignes)).not.toContain(j);
    expect(await ouvrirLien(depot, "0".repeat(64), fabrique, t0)).toEqual({ ok: false, motif: "invalide" });
    expect(await ouvrirLien(depot, "abc", fabrique, t0)).toEqual({ ok: false, motif: "invalide" });
    expect(await ouvrirLien(depot, null, fabrique, t0)).toEqual({ ok: false, motif: "invalide" });
  });
  it("un échec technique au clic laisse le lien utilisable", async () => {
    const { depot } = depotMemoire();
    const j = jetonDe(await creerLien(depot, "https://srv.invalid", "u1", "a@exemple.fr", t0));
    expect(await ouvrirLien(depot, j, async () => { throw new Error("panne"); }, apres(1))).toEqual({ ok: false, motif: "erreur" });
    expect((await ouvrirLien(depot, j, fabrique, apres(2))).ok).toBe(true);
  });
  it("le lien est masqué dans l'historique et le refus mène à l'écran « Lien expiré »", async () => {
    const { depot } = depotMemoire();
    const url = await creerLien(depot, "https://srv.invalid", "u1", "a@exemple.fr", t0);
    expect(redactForHistory(`<a href="${url}">x</a>`, [])).not.toContain(jetonDe(url)!);
    expect(pageRefus("expire")).toContain("error_code=otp_expired");
  });
  it("compte désactivé : aucun lien n'est fabriqué pour un mail d'accès", async () => {
    const admin = { auth: { admin: { generateLink: async () => ({ data: { user: { id: "u", banned_until: "2126-01-01T00:00:00Z" }, properties: { action_link: "https://auth.invalid/x" } }, error: null }) } } };
    await expect(generateSetPasswordLink(admin, "a@exemple.fr")).rejects.toThrow(COMPTE_DESACTIVE_SANS_LIEN);
  });
});
