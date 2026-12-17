// Capture mobile de justificatifs : préparation du fichier, appels serveur et statut réel.
// Toutes les écritures passent par les règles serveur (administrateurs seulement) ; rien n'est gardé dans le navigateur.
import { supabase } from "@/integrations/supabase/client";

export type LigneTva = { taux: number; base_ht: number | null; montant_tva: number | null };

export type TransactionLiee = {
  id: string; date_operation: string; libelle: string; montant: number; banque: string; statut: string;
  categorie?: string | null;
};

export type CaptureJustificatif = {
  id: string;
  created_at: string;
  nom_fichier: string;
  mime: string;
  storage_path: string;
  analyse_statut: "en_attente" | "en_cours" | "reussie" | "echouee";
  analyse_erreur: string | null;
  analyse_debut: string | null;
  analyse_tentatives: number;
  lisibilite: string | null;
  fournisseur: string | null;
  date_piece: string | null;
  montant_ttc: number | null;
  montant_ht: number | null;
  devise: string | null;
  sens: "depense" | "recette";
  tva_lignes: LigneTva[];
  tva_a_verifier: boolean;
  categorie_suggeree: string | null;
  categorie: string | null;
  banque: string | null;
  derniere_association: { transaction_id: string; mode: string; categorie_appliquee?: string | null } | null;
  transaction: TransactionLiee | null;
  nb_candidats: number;
};

export type Candidat = {
  transaction_id: string; date_operation: string; libelle: string; montant: number; banque: string;
  fournisseur_client: string | null; statut: string; ecart_jours: number; fournisseur_concorde: boolean; forte: boolean;
};

export const TAILLE_MAX = 15 * 1024 * 1024;
export const NOMBRE_LECTURES_MAX = 5;
/** Comptes bancaires déjà présents dans le rapprochement. */
export const COMPTES_BANCAIRES = ["BNP Paribas", "Revolut Pro", "American Express"];

const FORMATS: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heic", "application/pdf": "pdf",
};
const PAR_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic", heif: "image/heif", pdf: "application/pdf",
};

/** Format accepté d'un fichier (certains téléphones n'indiquent pas le type : on lit alors l'extension). */
export function formatFichier(fichier: { name: string; type: string }): { mime: string; extension: string } | null {
  const mime = FORMATS[fichier.type] ? fichier.type : PAR_EXTENSION[fichier.name.split(".").pop()?.toLowerCase() ?? ""];
  return mime ? { mime, extension: FORMATS[mime] } : null;
}

export function refusFichier(fichier: { name: string; type: string; size: number }): string | null {
  if (!formatFichier(fichier)) return "Format non accepté : photo (JPEG, PNG, WebP, HEIC) ou PDF uniquement.";
  if (fichier.size === 0) return "Fichier vide.";
  if (fichier.size > TAILLE_MAX) return "Fichier de plus de 15 Mo.";
  return null;
}

export async function empreinteSha256(fichier: Blob): Promise<string> {
  // Les anciens navigateurs de téléphone n'ont pas Blob.arrayBuffer : lecture par FileReader.
  const octets: ArrayBuffer = typeof fichier.arrayBuffer === "function"
    ? await fichier.arrayBuffer()
    : await new Promise((resolve, reject) => {
        const lecteur = new FileReader();
        lecteur.onload = () => resolve(lecteur.result as ArrayBuffer);
        lecteur.onerror = () => reject(new Error("Fichier illisible."));
        lecteur.readAsArrayBuffer(fichier);
      });
  const condensat = await crypto.subtle.digest("SHA-256", octets);
  return Array.from(new Uint8Array(condensat)).map((o) => o.toString(16).padStart(2, "0")).join("");
}

/** Copie JPEG allégée, utilisée seulement pour la lecture automatique. L'original est toujours conservé tel quel. */
export async function copieLecture(fichier: Blob, cote = 2200): Promise<Blob | null> {
  try {
    const image = await createImageBitmap(fichier);
    const echelle = Math.min(1, cote / Math.max(image.width, image.height));
    const toile = document.createElement("canvas");
    toile.width = Math.round(image.width * echelle);
    toile.height = Math.round(image.height * echelle);
    const contexte = toile.getContext("2d");
    if (!contexte) return null;
    contexte.drawImage(image, 0, 0, toile.width, toile.height);
    image.close?.();
    return await new Promise((resolve) => toile.toBlob((b) => resolve(b), "image/jpeg", 0.85));
  } catch {
    return null;
  }
}

const dejaPresent = (erreur: { message?: string; statusCode?: string } | null) =>
  !!erreur && (erreur.statusCode === "409" || /already exists|duplicate/i.test(erreur.message ?? ""));

export type ResultatEnregistrement = { captureId: string; doublon: boolean; rejoue: boolean };

/**
 * Enregistre le fichier dans le stockage privé puis la capture. Rejouable sans risque : le même fichier
 * (même empreinte) ou le même envoi (même identifiant) ne crée jamais une seconde capture.
 */
export async function enregistrerCapture(fichier: File, operationId: string, banque: string | null): Promise<ResultatEnregistrement> {
  const refus = refusFichier(fichier);
  if (refus) throw new Error(refus);
  const { mime, extension } = formatFichier(fichier)!;
  const sha = await empreinteSha256(fichier);
  const chemin = `captures/${sha}.${extension}`;
  const depot = supabase.storage.from("justificatifs");

  const { error: erreurEnvoi } = await depot.upload(chemin, fichier, { contentType: mime, upsert: false });
  if (erreurEnvoi && !dejaPresent(erreurEnvoi as never)) throw new Error("Le fichier n'a pas pu être enregistré : " + erreurEnvoi.message);

  let cheminLecture: string | null = null;
  if (mime.startsWith("image/") && (mime !== "image/jpeg" || fichier.size > 3 * 1024 * 1024)) {
    const copie = await copieLecture(fichier);
    if (copie) {
      const { error } = await depot.upload(`captures/${sha}_lecture.jpg`, copie, { contentType: "image/jpeg", upsert: false });
      if (!error || dejaPresent(error as never)) cheminLecture = `captures/${sha}_lecture.jpg`;
    }
  }

  // Même forme de lien que les justificatifs déjà enregistrés par l'écran de rapprochement.
  const { data: lien, error: erreurLien } = await depot.createSignedUrl(chemin, 60 * 60 * 24 * 365 * 5);
  if (erreurLien || !lien?.signedUrl) throw new Error("Fichier enregistré, mais son lien n'a pas pu être créé : réessayez.");

  const { data, error } = await supabase.rpc("capture_justificatif_creer", {
    p_operation_id: operationId, p_sha256: sha, p_storage_path: chemin, p_ocr_path: cheminLecture, p_url: lien.signedUrl,
    p_nom_fichier: fichier.name || `justificatif.${extension}`, p_mime: mime, p_taille: fichier.size, p_banque: banque,
  });
  if (error) throw new Error(error.message);
  const r = data as { capture_id: string; doublon: boolean; rejoue: boolean };
  return { captureId: r.capture_id, doublon: r.doublon, rejoue: r.rejoue };
}

export type ResultatLecture = { lecture: "reussie" | "echouee" | "non_lancee"; message?: string; rapprochement?: { resultat: string; raison?: string } };

/** Lance la lecture automatique sur le serveur. Jamais relancée toute seule : un résultat inconnu reste à la main de l'utilisateur. */
export async function lireCapture(captureId: string, forcer = false): Promise<ResultatLecture> {
  const { data, error } = await supabase.functions.invoke("ocr-justificatif", { body: { capture_id: captureId, forcer } });
  if (error) {
    const contexte = (error as { context?: Response }).context;
    if (contexte?.status === 409) return { lecture: "non_lancee" };
    throw new Error("La lecture automatique n'a pas répondu. Le ticket est enregistré : vérifiez son état avant de relancer.");
  }
  return data as ResultatLecture;
}

export async function listerCaptures(): Promise<CaptureJustificatif[]> {
  const { data, error } = await supabase.rpc("capture_justificatifs_liste", { p_limite: 60 });
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as CaptureJustificatif[];
}

export async function listerCandidats(captureId: string): Promise<Candidat[]> {
  const { data, error } = await supabase.rpc("capture_justificatif_candidats", { p_capture_id: captureId });
  if (error) throw new Error(error.message);
  return (data ?? []) as Candidat[];
}

export async function associerCapture(captureId: string, transactionId: string) {
  const { error } = await supabase.rpc("capture_justificatif_associer", { p_capture_id: captureId, p_transaction_id: transactionId });
  if (error) throw new Error(error.message);
}

export async function annulerAssociation(captureId: string) {
  const { data, error } = await supabase.rpc("capture_justificatif_annuler_association", { p_capture_id: captureId });
  if (error) throw new Error(error.message);
  if ((data as { annulee?: boolean })?.annulee !== true) throw new Error("Aucune association à annuler.");
}

export type Correction = Partial<{
  fournisseur: string; date_piece: string; montant_ttc: string; montant_ht: string; devise: string;
  sens: "depense" | "recette"; categorie: string; banque: string;
}>;

export async function corrigerCapture(captureId: string, champs: Correction) {
  const { error } = await supabase.rpc("capture_justificatif_corriger", { p_capture_id: captureId, p_champs: champs });
  if (error) throw new Error(error.message);
  // Les informations ont changé : nouvelle recherche, association seulement si elle est unique et forte.
  const { data } = await supabase.rpc("capture_justificatif_rapprocher_auto", { p_capture_id: captureId });
  return data as { resultat: string; raison?: string } | null;
}

/** Nouvelle recherche pour tous les tickets en attente (après un import ou une synchronisation bancaire). */
export async function relancerRapprochements(): Promise<{ examines: number; associes: number }> {
  const { data, error } = await supabase.rpc("capture_justificatifs_relancer");
  if (error) throw new Error(error.message);
  return data as { examines: number; associes: number };
}

/** Lien court (5 minutes) vers l'original, dans le stockage privé. */
export async function lienOriginal(chemin: string): Promise<string> {
  const { data, error } = await supabase.storage.from("justificatifs").createSignedUrl(chemin, 300);
  if (error || !data?.signedUrl) throw new Error("L'original n'a pas pu être ouvert.");
  return data.signedUrl;
}

export type StatutReel = {
  code: "associe" | "lecture_en_cours" | "lecture_a_faire" | "lecture_echouee" | "a_completer" | "a_valider" | "attente_transaction";
  libelle: string;
  detail: string;
  ton: "ok" | "action" | "attente" | "erreur";
};

/** Statut affiché : calculé à partir de ce que le serveur a réellement enregistré, jamais supposé. */
export function statutReel(c: CaptureJustificatif): StatutReel {
  if (c.transaction) {
    const mode = c.derniere_association?.transaction_id === c.transaction.id ? c.derniere_association.mode : null;
    return {
      code: "associe", ton: "ok", libelle: "Associé",
      detail: mode === "auto" ? "Associé automatiquement à la transaction bancaire." : mode === "manuelle" ? "Associé à la main à la transaction bancaire." : "Associé depuis le rapprochement bancaire.",
    };
  }
  if (c.analyse_statut === "en_cours") return { code: "lecture_en_cours", ton: "attente", libelle: "Lecture en cours", detail: "Ticket enregistré. Lecture automatique en cours." };
  if (c.analyse_statut === "en_attente") return { code: "lecture_a_faire", ton: "action", libelle: "Enregistré, non lu", detail: "Ticket enregistré. La lecture automatique n'a pas encore été faite." };
  if (c.analyse_statut === "echouee") return { code: "lecture_echouee", ton: "erreur", libelle: "Enregistré, lecture échouée", detail: c.analyse_erreur || "La lecture automatique a échoué." };
  if (c.montant_ttc == null || c.date_piece == null || !c.fournisseur || !c.devise) {
    return { code: "a_completer", ton: "action", libelle: "À compléter", detail: "Des informations n'ont pas pu être lues : complétez-les pour rechercher la transaction." };
  }
  if (c.nb_candidats > 0) {
    return { code: "a_valider", ton: "action", libelle: "À valider", detail: `${c.nb_candidats} transaction${c.nb_candidats > 1 ? "s" : ""} possible${c.nb_candidats > 1 ? "s" : ""} : choisissez la bonne.` };
  }
  return {
    code: "attente_transaction", ton: "attente", libelle: "En attente de la banque",
    detail: c.devise !== "EUR" ? "Montant en devise étrangère : association à faire à la main depuis le rapprochement bancaire." : "Aucune transaction correspondante pour l'instant. Le ticket sera recherché à chaque import bancaire.",
  };
}

/** Message montré en rouge sur un ticket qui attend sa transaction bancaire. */
export const MESSAGE_ATTENTE_BANQUE =
  "Ce justificatif sera automatiquement rapproché et catégorisé lors du prochain rapprochement bancaire, si une transaction correspondante est trouvée.";

/** Vrai quand le ticket peut être associé tout seul à l'arrivée de sa transaction (en euros, informations complètes). */
export const rapprochementAutomatiquePossible = (c: CaptureJustificatif) =>
  statutReel(c).code === "attente_transaction" && c.devise === "EUR";

/** Ce qu'est devenue la catégorie du ticket sur la transaction associée (lu dans la base). */
export function texteCategorieTransaction(c: CaptureJustificatif, libelle: (valeur: string) => string): string | null {
  if (!c.transaction) return null;
  const posee = c.derniere_association?.transaction_id === c.transaction.id ? c.derniere_association.categorie_appliquee : null;
  const actuelle = c.transaction.categorie;
  if (posee && actuelle === posee) return `Catégorie appliquée à la transaction : ${libelle(posee)}`;
  if (actuelle) return `Catégorie de la transaction conservée : ${libelle(actuelle)}`;
  return "Transaction sans catégorie : aucune catégorie reconnue sur ce ticket.";
}

export const euros = (montant: number | null | undefined, devise: string | null = "EUR") =>
  montant == null ? "—" : new Intl.NumberFormat("fr-FR", { style: "currency", currency: devise && /^[A-Z]{3}$/.test(devise) ? devise : "EUR" }).format(montant);

export const dateFr = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "—");

/** Texte de la TVA : uniquement ce qui a été lu sur le document. */
export function texteTva(c: Pick<CaptureJustificatif, "tva_lignes" | "devise">): string {
  if (!c.tva_lignes?.length) return "TVA non lue sur le document";
  return c.tva_lignes
    .map((l) => `TVA ${String(l.taux).replace(".", ",")} % : ${l.montant_tva == null ? "montant non lu" : euros(l.montant_tva, c.devise)}`)
    .join(" · ");
}
