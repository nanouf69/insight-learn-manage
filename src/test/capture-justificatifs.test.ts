import { describe, expect, it } from "vitest";
import { CATEGORIES } from "@/lib/comptabilite/categoriesRapprochement";
import {
  formatFichier, refusFichier, statutReel, texteTva, empreinteSha256, MESSAGE_ATTENTE_BANQUE, rapprochementAutomatiquePossible,
  texteCategorieTransaction, type CaptureJustificatif,
} from "@/lib/comptabilite/captureJustificatifs";
import {
  CATEGORIES_JUSTIFICATIFS, contenuDocument, lectureAcceptee, messageErreurLecture, normaliserOcr, SCHEMA_OCR,
} from "../../supabase/functions/_shared/ocrJustificatif";

const JOUR = "2026-12-17";
const lu = (plus: Record<string, unknown> = {}) => ({
  lisibilite: "bonne", fournisseur: "  TOTAL   ENERGIES ", date_piece: "2026-12-10", montant_ttc: 54.2, montant_ht: null,
  devise: "eur", sens: "depense", tva_lignes: [], categorie: "carburant", ...plus,
});
const capture = (plus: Partial<CaptureJustificatif> = {}): CaptureJustificatif => ({
  id: "c1", created_at: "2026-12-17T10:00:00Z", nom_fichier: "t.jpg", mime: "image/jpeg", storage_path: "captures/x.jpg",
  analyse_statut: "reussie", analyse_erreur: null, analyse_debut: null, analyse_tentatives: 1, lisibilite: "bonne",
  fournisseur: "Total", date_piece: "2026-12-10", montant_ttc: 54.2, montant_ht: null, devise: "EUR", sens: "depense",
  tva_lignes: [], tva_a_verifier: false, categorie_suggeree: "carburant", categorie: null, banque: null,
  derniere_association: null, transaction: null, nb_candidats: 0, ...plus,
});

describe("Lecture automatique des justificatifs : aucune valeur inventée", () => {
  it("ne calcule ni HT ni TVA quand le document n'en affiche pas", () => {
    const r = normaliserOcr(lu(), JOUR);
    expect(r).toMatchObject({ fournisseur: "TOTAL ENERGIES", montant_ttc: 54.2, montant_ht: null, tva_lignes: [], devise: "EUR", tva_a_verifier: false });
  });

  it("garde la TVA lue par taux et signale celle qui ne retombe pas sur le total, sans la corriger", () => {
    const juste = normaliserOcr(lu({ montant_ttc: 120, montant_ht: 100, tva_lignes: [{ taux: 20, base_ht: 100, montant_tva: 20 }] }), JOUR);
    expect(juste.tva_lignes).toEqual([{ taux: 20, base_ht: 100, montant_tva: 20 }]);
    expect(juste.tva_a_verifier).toBe(false);
    const deuxTaux = normaliserOcr(lu({ montant_ttc: 31.55, tva_lignes: [{ taux: 10, base_ht: 20, montant_tva: 2 }, { taux: 5.5, base_ht: 9.05, montant_tva: 0.5 }] }), JOUR);
    expect(deuxTaux.tva_lignes).toHaveLength(2);
    expect(deuxTaux.tva_a_verifier).toBe(false);
    const fausse = normaliserOcr(lu({ montant_ttc: 120, tva_lignes: [{ taux: 20, base_ht: 100, montant_tva: 25 }] }), JOUR);
    expect(fausse.tva_lignes[0].montant_tva).toBe(25);
    expect(fausse.tva_a_verifier).toBe(true);
  });

  it("écarte les lignes de TVA sans montant lu ou au taux invalide", () => {
    const r = normaliserOcr(lu({ tva_lignes: [{ taux: 20, base_ht: null, montant_tva: null }, { taux: 250, base_ht: 1, montant_tva: 1 }, { taux: "20", montant_tva: 3 }] }), JOUR);
    expect(r.tva_lignes).toEqual([]);
  });

  it("laisse vide une date impossible ou future, un montant nul, une devise ou une catégorie inconnue", () => {
    const r = normaliserOcr(lu({ date_piece: "2026-02-31", montant_ttc: 0, devise: "€", categorie: "voyage" }), JOUR);
    expect(r).toMatchObject({ date_piece: null, montant_ttc: null, devise: null, categorie: null });
    expect(normaliserOcr(lu({ date_piece: "2027-01-05" }), JOUR).date_piece).toBeNull();
    expect(normaliserOcr(lu({ date_piece: "10/12/2026" }), JOUR).date_piece).toBeNull();
  });

  it("ne retient rien d'un document illisible ou d'une réponse inattendue", () => {
    for (const brut of [lu({ lisibilite: "illisible" }), null, "texte", { montant_ttc: 12 }]) {
      const r = normaliserOcr(brut, JOUR);
      expect(r).toMatchObject({ lisibilite: "illisible", fournisseur: null, montant_ttc: null, tva_lignes: [] });
    }
  });

  it("propose exactement les catégories existantes du rapprochement", () => {
    expect(CATEGORIES_JUSTIFICATIFS.map((c) => c.value)).toEqual(CATEGORIES.map((c) => c.value));
    expect(SCHEMA_OCR.properties.categorie.enum).toContain("carburant");
    expect(SCHEMA_OCR.required).toEqual(Object.keys(SCHEMA_OCR.properties));
  });

  it("prépare l'image ou le PDF et refuse les formats illisibles", () => {
    expect(contenuDocument("application/pdf", "QQ==", "Facture.PDF")).toMatchObject({ type: "input_file", filename: "Facture.PDF" });
    expect(contenuDocument("image/jpeg", "QQ==", "a.jpg")).toMatchObject({ type: "input_image", image_url: "data:image/jpeg;base64,QQ==" });
    expect(lectureAcceptee("image/heic")).toBe(false);
    expect(messageErreurLecture("payment_required", 402)).toMatch(/Crédits/);
    expect(messageErreurLecture("timeout", undefined)).toMatch(/résultat est inconnu/);
  });
});

describe("Capture : fichier et statut réel", () => {
  it("accepte photos et PDF, y compris sans type déclaré, et refuse le reste", () => {
    expect(formatFichier({ name: "IMG_1.HEIC", type: "" })).toEqual({ mime: "image/heic", extension: "heic" });
    expect(formatFichier({ name: "a.jpeg", type: "image/jpeg" })?.extension).toBe("jpg");
    expect(refusFichier({ name: "a.pdf", type: "application/pdf", size: 10 })).toBeNull();
    expect(refusFichier({ name: "a.exe", type: "application/octet-stream", size: 10 })).toMatch(/Format/);
    expect(refusFichier({ name: "a.jpg", type: "image/jpeg", size: 0 })).toMatch(/vide/);
    expect(refusFichier({ name: "a.jpg", type: "image/jpeg", size: 16 * 1024 * 1024 })).toMatch(/15 Mo/);
  });

  it("calcule la même empreinte pour le même contenu", async () => {
    const a = await empreinteSha256(new Blob(["ticket"]));
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(await empreinteSha256(new Blob(["ticket"]))).toBe(a);
    expect(await empreinteSha256(new Blob(["autre"]))).not.toBe(a);
  });

  it("affiche le statut d'après ce que le serveur a enregistré", () => {
    const tx = { id: "t1", date_operation: "2026-12-11", libelle: "CB TOTAL", montant: -54.2, banque: "BNP Paribas", statut: "justifie" };
    expect(statutReel(capture({ transaction: tx, derniere_association: { transaction_id: "t1", mode: "auto" } })).detail).toMatch(/automatiquement/);
    expect(statutReel(capture({ transaction: tx })).detail).toMatch(/depuis le rapprochement/);
    // Une association mémorisée mais absente de la base n'est pas affichée comme associée.
    expect(statutReel(capture({ derniere_association: { transaction_id: "t1", mode: "auto" } })).code).toBe("attente_transaction");
    expect(statutReel(capture({ nb_candidats: 2 })).code).toBe("a_valider");
    expect(statutReel(capture({ montant_ttc: null })).code).toBe("a_completer");
    expect(statutReel(capture({ analyse_statut: "echouee", analyse_erreur: "Crédits épuisés" })).detail).toBe("Crédits épuisés");
    expect(statutReel(capture({ analyse_statut: "en_attente" })).code).toBe("lecture_a_faire");
    expect(statutReel(capture({ devise: "USD" })).detail).toMatch(/devise étrangère/);
  });

  it("annonce le rapprochement automatique seulement quand il est réellement possible", () => {
    expect(MESSAGE_ATTENTE_BANQUE).toBe("Ce justificatif sera automatiquement rapproché et catégorisé lors du prochain rapprochement bancaire, si une transaction correspondante est trouvée.");
    expect(rapprochementAutomatiquePossible(capture())).toBe(true);
    expect(rapprochementAutomatiquePossible(capture({ devise: "USD" }))).toBe(false);
    expect(rapprochementAutomatiquePossible(capture({ nb_candidats: 2 }))).toBe(false);
    expect(rapprochementAutomatiquePossible(capture({ devise: null }))).toBe(false);
    expect(rapprochementAutomatiquePossible(capture({ analyse_statut: "echouee" }))).toBe(false);
  });

  it("dit ce qu'est devenue la catégorie sur la transaction, d'après la base", () => {
    const tx = { id: "t1", date_operation: "2026-12-11", libelle: "CB TOTAL", montant: -54.2, banque: "BNP Paribas", statut: "justifie" };
    const nom = (v: string) => v.toUpperCase();
    expect(texteCategorieTransaction(capture(), nom)).toBeNull();
    expect(texteCategorieTransaction(capture({ transaction: { ...tx, categorie: "carburant" }, derniere_association: { transaction_id: "t1", mode: "auto", categorie_appliquee: "carburant" } }), nom)).toBe("Catégorie appliquée à la transaction : CARBURANT");
    expect(texteCategorieTransaction(capture({ transaction: { ...tx, categorie: "transport" }, derniere_association: { transaction_id: "t1", mode: "auto", categorie_appliquee: null } }), nom)).toBe("Catégorie de la transaction conservée : TRANSPORT");
    expect(texteCategorieTransaction(capture({ transaction: { ...tx, categorie: null } }), nom)).toMatch(/sans catégorie/);
  });

  it("n'affiche que la TVA lue", () => {
    expect(texteTva(capture())).toBe("TVA non lue sur le document");
    expect(texteTva(capture({ tva_lignes: [{ taux: 5.5, base_ht: null, montant_tva: 1.1 }] }))).toMatch(/TVA 5,5 % : 1,10/);
  });
});
