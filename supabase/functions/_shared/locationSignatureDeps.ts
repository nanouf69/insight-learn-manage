import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { LOCATION_MODEL, rowToFrozen, type LocationPrepareDeps, type LocationRow, type LocationSigningDeps } from "./locationSignatureCore.ts";
import { apposerSignatureLocataire } from "./locationPdfSigne.ts";
import { depsAttestation } from "./attestationFinDeps.ts";

const BUCKET = "documents-a-signer";
const COLS = "id, token, statut, apprenant_id, modele_code, modele_version, texte_fige, texte_empreinte, identite_figee, mail_objet_fige, mail_html_fige, envoi_etat, envoi_tente_le, envoye_le, envoi_erreur, signed_at, signe_le_paris, reponses, file_path, destinataire_nom, destinataire_email";
export const CONSENTEMENT_LOCATION = "J’ai lu ce contrat et ses annexes et j’accepte de signer électroniquement ce contrat de location.";

export async function sha256Octets(bytes: Uint8Array): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes).buffer);
  return Array.from(new Uint8Array(h)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
const parisNow = (d: Date) => d.toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "full", timeStyle: "medium" }) + " (heure de Paris)";

export function depsLocation(db: SupabaseClient, opts: { authHeader?: string; supabaseUrl?: string; userAgent?: string; adminId?: string | null } = {}) {
  const download = async (path: string): Promise<Uint8Array | null> => {
    const { data, error } = await db.storage.from(BUCKET).download(path);
    return error || !data ? null : new Uint8Array(await data.arrayBuffer());
  };
  const rowBy = async (col: "id" | "token", value: string): Promise<LocationRow | null> => {
    const { data, error } = await db.from("documents_a_signer").select(COLS).eq(col, value).eq("modele_code", LOCATION_MODEL).maybeSingle();
    if (error) throw error;
    return (data as unknown as LocationRow) ?? null;
  };
  const journal = async (operation: string, docId: string | null, learnerId: string, after: unknown) => {
    const { error } = await db.from("audit_journal").insert({ operation, cible_type: "documents_a_signer", cible_id: docId, apprenant_id: learnerId || null, auteur: opts.adminId ?? null, apres: after as never, origine: "contrat-location" });
    if (error) console.error("[contrat-location] journal non écrit", error.message);
  };
  const cas = async (id: string, patch: Record<string, unknown>, etat: string) => {
    const { data, error } = await db.from("documents_a_signer").update(patch).eq("id", id).eq("envoi_etat", etat).neq("statut", "signe").select("id");
    return !error && (data?.length ?? 0) === 1;
  };
  const mailer = depsAttestation(db, { authHeader: opts.authHeader, supabaseUrl: opts.supabaseUrl });

  const signing: LocationSigningDeps = {
    async read(id) { const r = await rowBy("id", id); return r ? rowToFrozen(r) : null; },
    async verify(doc) { const b = await download(doc.pdfPath); return !!b && (await sha256Octets(b)) === doc.fingerprint; },
    async claim(id, expected) {
      return expected === "prepare"
        ? cas(id, { envoi_etat: "envoi_en_cours", envoi_tente_le: new Date().toISOString(), envoi_erreur: null }, "prepare")
        : cas(id, { envoi_etat: "renvoi_en_cours" }, "envoye");
    },
    async mail(doc) {
      const r = await rowBy("id", doc.id);
      if (!r?.mail_objet_fige || !r.mail_html_fige || !r.destinataire_email || !r.apprenant_id) return "refused";
      const out = await mailer.envoyerMail({ to: r.destinataire_email, subject: r.mail_objet_fige, html: r.mail_html_fige, apprenantId: r.apprenant_id, forceSend: true }); // envoi manuel confirmé par l'administrateur : jamais écarté comme doublon récent
      if (out.issue !== "accepte") console.error("[contrat-location] envoi", out.issue, out.erreur);
      return out.issue === "accepte" ? "accepted" : out.issue === "refuse" ? "refused" : "unknown";
    },
    async finishMail(id, result, previous) {
      const now = new Date().toISOString();
      let ok: boolean;
      if (previous === "envoye") ok = await cas(id, { envoi_etat: result === "unknown" ? "indetermine" : "envoye" }, "renvoi_en_cours");
      else if (result === "accepted") ok = await cas(id, { envoi_etat: "envoye", statut: "envoye", envoye_le: now, sent_at: now }, "envoi_en_cours");
      else if (result === "refused") ok = await cas(id, { envoi_etat: "prepare", envoi_erreur: "Envoi refusé par la messagerie" }, "envoi_en_cours");
      else ok = await cas(id, { envoi_etat: "indetermine", envoi_erreur: "Issue de l'envoi inconnue" }, "envoi_en_cours");
      const r = await rowBy("id", id);
      await journal(`contrat_location.${previous === "envoye" ? "renvoi" : "envoi"}_${result}`, id, r?.apprenant_id ?? "", { le: now, destinataire: r?.destinataire_email ?? null, enregistre: ok });
      return ok;
    },
    async sign(id, fingerprint, png, operation) {
      const r = await rowBy("id", id);
      if (!r || r.statut === "signe" || r.texte_empreinte !== fingerprint) return false;
      const original = await download(r.file_path);
      if (!original || (await sha256Octets(original)) !== fingerprint) return false;
      let zone = null;
      try { zone = JSON.parse(r.texte_fige ?? "null")?.zoneSignature ?? null; } catch { zone = null; }
      const now = new Date();
      const signeLe = parisNow(now);
      const signed = await apposerSignatureLocataire(original, png, zone, { nom: r.destinataire_nom ?? "", signeLe, empreinte: fingerprint, reference: r.identite_figee?.reference ?? "" });
      // Nouveau fichier propre à cette opération : l'original figé n'est jamais réécrit.
      const signedPath = `${r.file_path.replace(/\.pdf$/i, "")}-signe-${operation}-${crypto.randomUUID()}.pdf`;
      const up = await db.storage.from(BUCKET).upload(signedPath, signed, { contentType: "application/pdf", upsert: false });
      if (up.error) { console.error("[contrat-location] PDF signé non enregistré", up.error.message); return false; }
      const signedSha = await sha256Octets(signed);
      const { data, error } = await db.from("documents_a_signer").update({
        reponses: { signature: png, consentement: CONSENTEMENT_LOCATION, empreinte_signee: fingerprint, signed_pdf_path: signedPath, signed_pdf_sha256: signedSha, operation_id: operation, nom: r.destinataire_nom, email: r.destinataire_email, user_agent: (opts.userAgent ?? "").slice(0, 300) },
        statut: "signe", signed_at: now.toISOString(), signe_le_paris: signeLe,
      }).eq("id", id).neq("statut", "signe").select("id");
      if (error || (data?.length ?? 0) !== 1) return false;
      await journal("contrat_location.signe_locataire", id, r.apprenant_id ?? "", { signed_at: now.toISOString(), empreinte_signee: fingerprint, signed_pdf_path: signedPath, signed_pdf_sha256: signedSha });
      return true;
    },
  };

  const preparing: LocationPrepareDeps = {
    now: () => new Date(),
    newToken: () => Array.from(crypto.getRandomValues(new Uint8Array(24))).map((b) => b.toString(16).padStart(2, "0")).join(""),
    publicLink: (t) => `https://gestion.ftransport.fr/document-a-signer/${t}`,
    download, sha256: sha256Octets,
    async insert(row) {
      const { data, error } = await db.from("documents_a_signer").upsert(row, { onConflict: "modele_code,apprenant_id,cle_envoi,modele_version", ignoreDuplicates: true }).select("id");
      if (error) throw error;
      return data?.[0] ? { id: data[0].id as string } : null;
    },
    async findByFingerprint(learnerId, fingerprint) {
      const { data, error } = await db.from("documents_a_signer").select("id").eq("modele_code", LOCATION_MODEL).eq("apprenant_id", learnerId).eq("cle_envoi", fingerprint).limit(1);
      if (error) throw error;
      return data?.[0] ? { id: data[0].id as string } : null;
    },
    journal,
  };

  /** Vue du destinataire : jamais le tracé brut ni les données internes, seulement des liens temporaires. */
  const publicView = async (r: LocationRow) => {
    const url = async (path: string | null | undefined) => path ? (await db.storage.from(BUCKET).createSignedUrl(path, 3600)).data?.signedUrl ?? null : null;
    const signe = r.statut === "signe";
    const original = await download(r.file_path);
    if (!original || (await sha256Octets(original)) !== r.texte_empreinte) throw new Error("Contrat non conforme à son empreinte.");
    if (signe) {
      const signedPath = String(r.reponses?.signed_pdf_path ?? "");
      const signed = signedPath ? await download(signedPath) : null;
      if (!signed || (await sha256Octets(signed)) !== r.reponses?.signed_pdf_sha256) throw new Error("PDF signé non conforme à sa preuve.");
    }
    return {
      modele_code: LOCATION_MODEL, reference: r.identite_figee?.reference ?? "", destinataire_nom: r.destinataire_nom ?? "",
      texte_empreinte: r.texte_empreinte ?? "", statut: signe ? "signe" : "envoye", fileUrl: await url(r.file_path),
      ...(signe ? { signedFileUrl: await url(String(r.reponses?.signed_pdf_path ?? "")), signed_at: r.signed_at } : {}),
    };
  };
  return { signing, preparing, rowBy, publicView };
}
