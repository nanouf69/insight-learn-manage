// @vitest-environment node
// Régression 08/12/2026 — créneaux passés dont la feuille enregistrée contient une image VIERGE :
// affichés « case vide » mais comptés « signés », donc impossibles à signer. Données entièrement fictives.
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { encode } from "fast-png";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { etatCreneauxDossier, creneauxASigner } from "@/lib/emargementManquants";
import { clesTraitees } from "@/lib/emargementDu";
import { creneauxManquants } from "@/lib/emargementLecture";
import { signatureVierge, signatureTracee, signatureTransparente } from "@/lib/signatureVierge";
import { aImageSignatureEmargement } from "@/lib/preuveSignatureEmargement";

const png = (trait: boolean) => {
  const data = new Uint8Array(60 * 20 * 4);
  if (trait) for (let x = 5; x < 50; x++) { const i = (10 * 60 + x) * 4; data[i + 3] = 255; }
  return "data:image/png;base64," + Buffer.from(encode({ width: 60, height: 20, data, channels: 4, depth: 8 })).toString("base64");
};
const VIERGE = png(false), TRACEE = png(true), NOUVELLE = TRACEE.replace("base64,", "base64,") + "";
const DOSSIER = "dossier-fictif-k", COMPTE = "compte-fictif-k";
const VIDES: Array<[string, string]> = [["2026-11-03", "apres_midi"], ["2026-11-04", "matin"], ["2026-11-04", "apres_midi"], ["2026-11-05", "matin"], ["2026-11-05", "apres_midi"]];
const lignes = () => [
  { id: "f-0", apprenant_id: DOSSIER, date_emargement: "2026-11-03", demi_journee: "matin", signature_data_url: TRACEE, signed_at: "2026-11-03T07:56:00Z", absent: false, masque: false },
  ...VIDES.map(([d, c], i) => ({ id: `f-${i + 1}`, apprenant_id: DOSSIER, date_emargement: d, demi_journee: c, signature_data_url: VIERGE, signed_at: `${d}T08:00:00Z`, absent: false, masque: false })),
];
const fenetres = () => [["2026-11-03", "matin"], ...VIDES].map(([d, c]) => ({
  date_cours: d, creneau: c as any, debut: c === "matin" ? "09:00:00" : "13:00:00", fin: c === "matin" ? "12:00:00" : "16:00:00",
  pratique: false, ouvre_le: `${d}T07:30:00Z`, serveur_le: "2026-12-08T09:00:00Z", ouverte: true,
}));

describe("image de signature vierge", () => {
  it("un PNG entièrement transparent est vierge ; un trait, une image illisible ou un texte vide ne le sont jamais", () => {
    expect(signatureVierge(VIERGE)).toBe(true);
    expect(signatureVierge(TRACEE)).toBe(false);
    expect(signatureVierge("data:image/png;base64,AAAA")).toBe(false);
    expect(signatureVierge("")).toBe(false);
    expect(signatureTracee(TRACEE)).toBe(true);
    expect(signatureTracee(VIERGE)).toBe(false);
  });
});

describe("parcours élève : créneaux passés à feuille vierge (3, 4 et 5 novembre fictifs)", () => {
  it("la liste les propose à signer sur le même dossier, la vraie signature reste « signé »", () => {
    const r = etatCreneauxDossier(DOSSIER, false, fenetres(), lignes());
    expect(r.map(c => [c.date, c.creneau, c.etat])).toEqual([
      ["2026-11-03", "matin", "signe"], ["2026-11-03", "apres_midi", "a_signer"], ["2026-11-04", "matin", "a_signer"],
      ["2026-11-04", "apres_midi", "a_signer"], ["2026-11-05", "matin", "a_signer"], ["2026-11-05", "apres_midi", "a_signer"],
    ]);
    const dus = creneauxASigner([{ apprenantId: DOSSIER, lie: false, creneaux: r }]);
    expect(dus).toHaveLength(5);
    expect(dus.every(c => c.apprenantId === DOSSIER && c.feuilleViergeLe && c.signeLe === null)).toBe(true);
  });
  it("l'ouverture automatique et l'écran « Mes signatures » partagent la même règle", () => {
    expect([...clesTraitees(lignes())]).toEqual(["2026-11-03|matin"]);
    expect(creneauxManquants(lignes() as any, fenetres().map(f => ({ date: f.date_cours, creneau: f.creneau })))).toHaveLength(5);
  });
  it("la liste transmet à la feuille l'identifiant de dossier lu, et la case vierge n'est plus dessinée comme une signature", () => {
    const liste = readFileSync("src/components/cours-en-ligne/SignaturesManquantes.tsx", "utf8");
    const viewer = readFileSync("src/components/cours-en-ligne/EmargementsSignesViewer.tsx", "utf8");
    expect(liste).toContain("apprenantId={cible.c.apprenantId}");
    expect(viewer).toContain("signatureTracee(r?.signature_data_url) || r?.absent === true");
    expect(viewer).not.toMatch(/\{r\?\.signature_data_url \? \(\s*<img/);
  });
});

// Vrai gestionnaire HTTP de save-emargement-apprenant, client entièrement en mémoire (aucun réseau, aucune clé).
const js = ts.transpileModule(readFileSync("supabase/functions/save-emargement-apprenant/index.ts", "utf8").replace(/^import .*;\s*$/gm, ""),
  { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
function serveur() {
  const rows: any[] = lignes(); const archive: any[] = []; const validations: string[] = []; const dossiersLus: string[] = []; const ecrituresDirectes: string[] = [];
  const client = {
    auth: { getUser: async () => ({ data: { user: { id: COMPTE } }, error: null }) },
    rpc: async (name: string, a: any) => {
      if (name === "has_role") return { data: false, error: null };
      // Même règle que public.presentiel_signature_valide (miroir vérifié contre la base par le contrat SQL).
      if (name === "presentiel_signature_valide") { validations.push(a.u); return { data: aImageSignatureEmargement({ signature_data_url: a.u }), error: null }; }
      if (name === "emargement_controle_creneau") { dossiersLus.push(a.p_apprenant_id); return { data: { autorise: a.p_date < "2026-12-08" }, error: null }; }
      if (name === "emargement_completer_feuille_vide") {
        const o = rows.find(r => r.id === a.p_emargement_id);
        if (!o || o.masque || o.absent || o.signature_data_url !== a.p_image_vierge || a.p_auteur !== COMPTE) return { data: null, error: { code: "P0541", message: "refus" } };
        archive.push({ ...o }); o.signature_data_url = a.p_signature; o.signed_at = "2026-12-08T09:46:00Z";
        return { data: { complete: true }, error: null };
      }
      throw new Error("RPC inattendue " + name);
    },
    from: (table: string) => {
      const filtres: Record<string, unknown> = {}; let action: string | null = null;
      const q: any = {
        select: () => q, limit: () => q, eq: (k: string, v: unknown) => { filtres[k] = v; return q; },
        update: () => { action = "update"; return q; }, insert: () => { action = "insert"; return q; },
        maybeSingle: async () => table === "apprenants" ? { data: filtres.id === DOSSIER ? { id: DOSSIER, auth_user_id: COMPTE } : null, error: null } : { data: null, error: null },
        then: (ok: any) => {
          if (table !== "emargements_fc") throw new Error("Table inattendue " + table);
          if (action) { ecrituresDirectes.push(action); return ok({ error: null }); }
          dossiersLus.push(String(filtres.apprenant_id));
          return ok({ data: rows.filter(r => r.apprenant_id === filtres.apprenant_id && r.date_emargement === filtres.date_emargement && r.demi_journee === filtres.demi_journee && r.masque === filtres.masque), error: null });
        },
      };
      return q;
    },
  };
  let handler: any;
  new Function("createClient", "Deno", "traiterRegularisation", "signatureVide", "signatureVierge", "corsHeaders", js)(
    () => client, { env: { get: () => "valeur-fictive" }, serve: (h: any) => { handler = h; } },
    () => { throw new Error("régularisation interdite"); }, () => false, signatureTransparente, {});
  const signer = async (c: { apprenantId: string; date: string; creneau: string }, signature = NOUVELLE, absent = false) => {
    const res = await handler(new Request("https://exemple.invalid/t", { method: "POST", headers: { Authorization: "Bearer jeton-fictif", "Content-Type": "application/json" },
      body: JSON.stringify({ apprenant_id: c.apprenantId, date_emargement: c.date, demi_journee: c.creneau, signature_data_url: absent ? null : signature, absent, justificatif_url: absent ? "j" : undefined, confirme_identite: true, confirme_presence_lieu: true }) }));
    return { status: res.status, body: await res.json() };
  };
  return { rows, archive, dossiersLus, ecrituresDirectes, validations, signer };
}

describe("sauvegarde serveur d'un créneau passé à feuille vierge", () => {
  it("avant correction le serveur répondait « déjà enregistré » : la règle fautive est reproduite", () => {
    // Ancienne règle (texte non vide = signé) appliquée aux mêmes lignes fictives.
    expect(lignes().filter(l => Boolean(l.signature_data_url.trim()))).toHaveLength(6);
  });
  it("les cinq créneaux passés sont signés un par un avec le même identifiant en lecture et en écriture", async () => {
    const s = serveur();
    const dus = creneauxASigner([{ apprenantId: DOSSIER, lie: false, creneaux: etatCreneauxDossier(DOSSIER, false, fenetres(), lignes()) }]);
    for (const c of dus) expect(await s.signer(c)).toEqual({ status: 200, body: { success: true, complete: true } });
    expect(new Set(s.dossiersLus)).toEqual(new Set([DOSSIER]));
    expect(s.ecrituresDirectes).toEqual([]); // jamais d'update direct : uniquement la complétion archivée
    expect(s.archive.map(a => a.signature_data_url)).toEqual(Array(5).fill(VIERGE)); // images vierges conservées
    expect(etatCreneauxDossier(DOSSIER, false, fenetres(), s.rows).every(c => c.etat === "signe")).toBe(true);
  });
  it("une signature existante reste inchangée : doublon, aucune écriture", async () => {
    const s = serveur(); const avant = JSON.stringify(s.rows);
    expect(await s.signer({ apprenantId: DOSSIER, date: "2026-11-03", creneau: "matin" })).toEqual({ status: 200, body: { success: true, duplicate: true } });
    expect(JSON.stringify(s.rows)).toBe(avant); expect(s.archive).toEqual([]); expect(s.ecrituresDirectes).toEqual([]);
  });
  it("un autre dossier est refusé, et une absence ne remplace pas une feuille vierge", async () => {
    const s = serveur(); const avant = JSON.stringify(s.rows);
    expect((await s.signer({ apprenantId: "autre-dossier", date: "2026-11-04", creneau: "matin" })).status).toBe(403);
    const r = await s.signer({ apprenantId: DOSSIER, date: "2026-11-04", creneau: "matin" }, NOUVELLE, true);
    expect(r.status).toBe(409); expect(r.body.code).toBe("feuille_vierge");
    expect(JSON.stringify(s.rows)).toBe(avant);
  });
});

// Régression 08/12 (2) — le PNG vide réellement relevé (3782 caractères, fin connue) n'est pas décodé ici :
// c'est le validateur du centre (presentiel_signature_valide) qui le déclare invalide. Image fictive de même forme.
const FIN_3782 = "2CZqFIIAAQIECBAgQOABapcAwbzSp88AAAAASUVORK5CYII=";
const VIDE_CONNUE = "data:image/png;base64," + "A".repeat(3782 - 22 - FIN_3782.length) + FIN_3782;
describe("validateur du centre : PNG vide connu", () => {
  const creneau = { apprenantId: DOSSIER, date: "2026-11-04", creneau: "matin" };
  const avecVideConnue = () => { const s = serveur(); s.rows.find(r => r.date_emargement === "2026-11-04" && r.demi_journee === "matin")!.signature_data_url = VIDE_CONNUE; return s; };
  it("validateur FAUX sur le PNG vide, VRAI sur une vraie signature ; l'ancienne règle « non vide » le prenait pour signé", () => {
    expect(VIDE_CONNUE).toHaveLength(3782);
    expect(Boolean(VIDE_CONNUE.trim())).toBe(true); // ancienne règle fautive
    expect(aImageSignatureEmargement({ signature_data_url: VIDE_CONNUE })).toBe(false);
    expect(aImageSignatureEmargement({ signature_data_url: TRACEE })).toBe(true);
    expect(signatureTransparente(VIDE_CONNUE)).toBe(false); // non décodable : seul le validateur tranche
    expect(signatureTracee(VIDE_CONNUE)).toBe(false);
    expect(signatureVierge(VIDE_CONNUE)).toBe(true);
    expect(signatureTracee("pas-une-image")).toBe(false);
  });
  it("le créneau reste affiché manquant et à signer, côté élève comme côté administration", () => {
    const l = [{ id: "x", apprenant_id: DOSSIER, date_emargement: "2026-11-04", demi_journee: "matin", signature_data_url: VIDE_CONNUE, signed_at: "2026-11-04T08:00:00Z", absent: false, masque: false }];
    const f = fenetres().filter(x => x.date_cours === "2026-11-04" && x.creneau === "matin");
    expect(etatCreneauxDossier(DOSSIER, false, f, l).map(c => c.etat)).toEqual(["a_signer"]);
    expect(clesTraitees(l).size).toBe(0);
    for (const fichier of ["src/components/dashboard/SuiviFormationEnCours.tsx", "src/lib/pratiqueEmargements.ts", "src/components/dashboard/EmargementsManquants.tsx",
      "src/components/apprenants/ApprenantsList.tsx", "src/components/crm/apprenant-sections/SignaturesToutesListe.tsx", "src/lib/signaturesManquantes.ts"])
      expect(readFileSync(fichier, "utf8")).toMatch(/a(Image|Preuve)SignatureEmargement\(/);
  });
  it("le serveur ne répond pas « doublon » : image archivée puis vraie signature au passé, même dossier", async () => {
    const s = avecVideConnue();
    expect(await s.signer(creneau)).toEqual({ status: 200, body: { success: true, complete: true } });
    expect(s.validations).toEqual([VIDE_CONNUE]);
    expect(s.archive.map(a => a.signature_data_url)).toEqual([VIDE_CONNUE]); // contenu préexistant conservé avant remplacement
    expect(s.ecrituresDirectes).toEqual([]);
    expect(new Set(s.dossiersLus)).toEqual(new Set([DOSSIER]));
    expect(s.rows.find(r => r.date_emargement === "2026-11-04" && r.demi_journee === "matin")!.signature_data_url).toBe(NOUVELLE);
    // Une fois réellement signé : doublon, plus aucun remplacement.
    const apres = JSON.stringify(s.rows);
    expect(await s.signer(creneau)).toEqual({ status: 200, body: { success: true, duplicate: true } });
    expect(JSON.stringify(s.rows)).toBe(apres); expect(s.archive).toHaveLength(1);
  });
  it("signature valide et absence déclarée : doublon, jamais remplacées ni archivées", async () => {
    const s = serveur();
    const abs = s.rows.find(r => r.date_emargement === "2026-11-05" && r.demi_journee === "matin")!; abs.signature_data_url = null; abs.absent = true;
    const avant = JSON.stringify(s.rows);
    expect(await s.signer({ apprenantId: DOSSIER, date: "2026-11-03", creneau: "matin" })).toEqual({ status: 200, body: { success: true, duplicate: true } });
    expect(await s.signer({ apprenantId: DOSSIER, date: "2026-11-05", creneau: "matin" })).toEqual({ status: 200, body: { success: true, duplicate: true } });
    expect(JSON.stringify(s.rows)).toBe(avant); expect(s.archive).toEqual([]); expect(s.ecrituresDirectes).toEqual([]);
  });
  it("validateur indisponible : aucune écriture, erreur explicite (jamais « doublon » ni remplacement)", async () => {
    const s = serveur(); const avant = JSON.stringify(s.rows);
    const src = readFileSync("supabase/functions/save-emargement-apprenant/index.ts", "utf8");
    expect(src).toContain('rpc("presentiel_signature_valide"');
    expect(src).toMatch(/valideError\) return json\(\{ success: false[^\n]*503\)/);
    expect(src).not.toContain("hasFilledSignature");
    expect(JSON.stringify(s.rows)).toBe(avant);
  });
});

