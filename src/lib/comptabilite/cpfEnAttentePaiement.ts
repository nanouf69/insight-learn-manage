/**
 * Vue d'ensemble > « CPF en attente de paiement » : calcul pur, en centimes entiers, lecture seule.
 * Affichage uniquement : ne nourrit ni constats, ni paiements, ni statuts de facture.
 */
import type { TraceCorbeilleFacture } from "./corbeilleFactures";
import { centimes, estFactureCpf, facturesRetenues, sansAccents, type FactureTableau, type LigneReleveCdc } from "./tableauBordComptable";

export interface LigneReleveAttente extends LigneReleveCdc { date: string }
/** Un relevé importé de la Caisse des Dépôts (cpf_exports) et sa date d'import. */
export interface ReleveCdc { created_at: string | null; lignes: LigneReleveAttente[] }
export interface FactureAttente extends FactureTableau {
  apprenant_id?: string | null; date_echeance?: string | null;
}
export interface ApprenantNom { id: string; nom: string | null; prenom: string | null }
export interface RattachementNom { facture_id: string; apprenant_id: string | null; nom_apprenant: string | null }
export interface DossierEleve { numero_dossier: string; nom: string | null; prenom: string | null }

export type CategorieAttente = "en_attente_releve" | "pas_encore_releve";
export interface FactureCpfAttente {
  id: string; numero: string; dateEmission: string | null; apprenant: string; montant: number;
  categorie: CategorieAttente; statut: string; statutCrm: string | null;
  /** Date de règlement indiquée par le relevé pour une ligne en attente ; null si inconnue. */
  datePrevue: string | null;
  /** Échéance enregistrée sur la facture du CRM (ce n'est pas une date de paiement annoncée). */
  echeance: string | null;
}
export interface AvanceCpf {
  dossier: string; numero: string; dateEmission: string; montant: number; statut: string; datePrevue: string | null; eleve: string;
}
export interface Total { nb: number; montant: number }
export interface SyntheseCpfAttente {
  /** Dernière date d'émission d'une facture réellement présente dans les relevés importés ; null = aucun relevé. */
  derniereEmissionReleve: string | null;
  dernierImport: string | null;
  enAttenteReleve: FactureCpfAttente[];
  pasEncoreReleve: FactureCpfAttente[];
  avancesEnAttente: AvanceCpf[];
  avancesRejetees: AvanceCpf[];
  /** Factures « Rejeté » dans le relevé et toujours actives dans le CRM : alerte. */
  rejeteesActives: FactureCpfAttente[];
  /** Lignes « En attente » du relevé sans facture CPF active au même numéro dans le CRM. */
  enAttenteSansFactureActive: Total;
  totaux: { enAttenteReleve: Total; pasEncoreReleve: Total; avancesEnAttente: Total; avancesRejetees: Total; general: Total };
}

const cle = (s: string | null | undefined) => (s ?? "").normalize("NFKC").trim().toUpperCase().replace(/\s+/g, "");
export const estStatutEnAttente = (s: string) => sansAccents(s).includes("attente");
export const estStatutRejete = (s: string) => sansAccents(s).startsWith("rejet");
const total = (l: { montant: number }[]): Total => ({ nb: l.length, montant: l.reduce((t, x) => t + x.montant, 0) });
const nomComplet = (nom: string | null | undefined, prenom: string | null | undefined) => [nom, prenom].map(x => (x ?? "").trim()).filter(Boolean).join(" ");

export function cpfEnAttentePaiement(p: {
  factures: FactureAttente[]; traces: TraceCorbeilleFacture[]; releves: ReleveCdc[];
  apprenants?: ApprenantNom[]; rattachements?: RattachementNom[]; dossiers?: DossierEleve[];
}): SyntheseCpfAttente {
  const releves = [...p.releves].sort((a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? ""));
  // État de chaque numéro : celui du relevé le plus récent qui le contient.
  const etatFacture = new Map<string, LigneReleveAttente[]>();
  const etatAvance = new Map<string, LigneReleveAttente[]>();
  const tousNumeros = new Set<string>();
  let derniereEmission: string | null = null;
  for (const r of releves) {
    const facturesImport = new Map<string, LigneReleveAttente[]>();
    const avancesImport = new Map<string, LigneReleveAttente[]>();
    for (const l of r.lignes) {
      const avance = l.type.trim().toUpperCase() === "AVANCE";
      const k = avance ? `${cle(l.dossier)}|${cle(l.numero)}` : cle(l.numero);
      const cible = avance ? avancesImport : facturesImport;
      cible.set(k, [...(cible.get(k) ?? []), l]);
      if (!avance) {
        tousNumeros.add(k);
        if (l.date && (!derniereEmission || l.date > derniereEmission)) derniereEmission = l.date;
      }
    }
    for (const [k, v] of facturesImport) etatFacture.set(k, v);
    for (const [k, v] of avancesImport) etatAvance.set(k, v);
  }

  const noms = new Map((p.apprenants ?? []).map(a => [a.id, nomComplet(a.nom, a.prenom)]));
  const rattaches = new Map<string, string[]>();
  for (const r of p.rattachements ?? []) {
    const n = (r.apprenant_id && noms.get(r.apprenant_id)) || (r.nom_apprenant ?? "").trim();
    if (n) rattaches.set(r.facture_id, [...(rattaches.get(r.facture_id) ?? []), n]);
  }
  const apprenant = (f: FactureAttente) => {
    const liste = [f.apprenant_id ? noms.get(f.apprenant_id) ?? "" : "", ...(rattaches.get(f.id) ?? [])].filter(Boolean);
    return [...new Set(liste)].join(" · ") || "—";
  };
  const ligne = (f: FactureAttente, categorie: CategorieAttente, statut: string, datePrevue: string | null): FactureCpfAttente => ({
    id: f.id, numero: f.numero ?? "—", dateEmission: f.date_emission, apprenant: apprenant(f), montant: centimes(f.montant_ttc),
    categorie, statut, statutCrm: f.statut, datePrevue, echeance: f.date_echeance ?? null,
  });
  const tri = (a: FactureCpfAttente, b: FactureCpfAttente) =>
    (a.dateEmission ?? "").localeCompare(b.dateEmission ?? "") || a.numero.localeCompare(b.numero) || a.id.localeCompare(b.id);

  const actives = facturesRetenues(p.factures, p.traces).filter(estFactureCpf);
  const enAttenteReleve: FactureCpfAttente[] = [], pasEncoreReleve: FactureCpfAttente[] = [], rejeteesActives: FactureCpfAttente[] = [];
  const numerosActifs = new Set<string>();
  for (const f of actives) {
    const k = cle(f.numero);
    if (k) numerosActifs.add(k);
    const lignesReleve = k ? etatFacture.get(k) : undefined;
    const attente = lignesReleve?.find(l => estStatutEnAttente(l.statut));
    if (attente) enAttenteReleve.push(ligne(f, "en_attente_releve", "En attente (relevé Caisse des Dépôts)", attente.dateReglement));
    else if (lignesReleve?.some(l => estStatutRejete(l.statut))) rejeteesActives.push(ligne(f, "en_attente_releve", "Rejeté (relevé Caisse des Dépôts)", null));
    else if (derniereEmission && !tousNumeros.has(k) && (f.date_emission ?? "") > derniereEmission)
      pasEncoreReleve.push(ligne(f, "pas_encore_releve", "Pas encore dans le relevé", null));
  }
  const enAttenteSansFactureActive: Total = { nb: 0, montant: 0 };
  for (const [k, ls] of etatFacture) {
    if (numerosActifs.has(k)) continue;
    for (const l of ls) if (estStatutEnAttente(l.statut)) { enAttenteSansFactureActive.nb += 1; enAttenteSansFactureActive.montant += centimes(l.montantReglement); }
  }

  const eleves = new Map<string, Set<string>>();
  for (const d of p.dossiers ?? []) {
    const n = nomComplet(d.nom, d.prenom);
    if (n) eleves.set(cle(d.numero_dossier), (eleves.get(cle(d.numero_dossier)) ?? new Set()).add(n));
  }
  const avancesEnAttente: AvanceCpf[] = [], avancesRejetees: AvanceCpf[] = [];
  for (const ls of etatAvance.values()) for (const l of ls) {
    const cible = estStatutEnAttente(l.statut) ? avancesEnAttente : estStatutRejete(l.statut) ? avancesRejetees : null;
    if (!cible) continue;
    const titulaires = eleves.get(cle(l.dossier));
    cible.push({
      dossier: l.dossier.trim(), numero: l.numero.trim(), dateEmission: l.date, montant: centimes(l.montantReglement), statut: l.statut.trim(),
      datePrevue: l.dateReglement, eleve: titulaires?.size === 1 ? [...titulaires][0] : "—",
    });
  }
  const triAvance = (a: AvanceCpf, b: AvanceCpf) => a.dateEmission.localeCompare(b.dateEmission) || a.numero.localeCompare(b.numero);
  enAttenteReleve.sort(tri); pasEncoreReleve.sort(tri); rejeteesActives.sort(tri); avancesEnAttente.sort(triAvance); avancesRejetees.sort(triAvance);

  const t = { enAttenteReleve: total(enAttenteReleve), pasEncoreReleve: total(pasEncoreReleve), avancesEnAttente: total(avancesEnAttente), avancesRejetees: total(avancesRejetees) };
  return {
    derniereEmissionReleve: derniereEmission, dernierImport: releves.length ? releves[releves.length - 1].created_at : null,
    enAttenteReleve, pasEncoreReleve, avancesEnAttente, avancesRejetees, rejeteesActives, enAttenteSansFactureActive,
    totaux: { ...t, general: { nb: t.enAttenteReleve.nb + t.pasEncoreReleve.nb + t.avancesEnAttente.nb, montant: t.enAttenteReleve.montant + t.pasEncoreReleve.montant + t.avancesEnAttente.montant } },
  };
}
