/**
 * Registre « n° de dossier CPF → titulaire » (cpf_dossiers_eleves, ajout seul) : chargement d'un tableur des dossiers
 * Mon Compte Formation (Excel ou CSV). Seuls le n° de dossier, le nom et le prénom sont lus ; aucune facture, aucun
 * paiement ni aucune fiche n'est créé ou modifié. Un dossier déjà connu n'est jamais remplacé.
 */
import { supabase } from "@/integrations/supabase/client";
import { associerColonnes, tableauDepuisFichier, type Cellule } from "./importDossiersFacturation";

export interface TitulaireDossier { numero_dossier: string; nom: string; prenom: string }
const texte = (v: Cellule) => (v instanceof Date ? "" : String(v ?? "").replace(/\s+/g, " ").trim());

/** Titulaires lus dans le tableur ; un dossier portant deux noms différents est écarté (jamais deviné). */
export function titulairesDepuisTableau(tableau: Cellule[][]): { titulaires: TitulaireDossier[]; ecartees: number } {
  const a = associerColonnes(tableau[0] ?? []);
  if (a.numeroDossier === null || a.nom === null) throw new Error("Colonnes NUMERO_DOSSIER et NOM introuvables dans ce tableur.");
  const parDossier = new Map<string, TitulaireDossier | null>();
  let ecartees = 0;
  for (const l of tableau.slice(1)) {
    const numero = texte(l[a.numeroDossier]).replace(/\D/g, ""), nom = texte(l[a.nom]).slice(0, 200), prenom = (a.prenom === null ? "" : texte(l[a.prenom])).slice(0, 200);
    if (!numero && !nom) continue;
    if (!/^\d{6,20}$/.test(numero) || !nom) { ecartees += 1; continue; }
    const connu = parDossier.get(numero);
    if (connu === undefined) parDossier.set(numero, { numero_dossier: numero, nom, prenom });
    else if (connu && (connu.nom.toUpperCase() !== nom.toUpperCase() || connu.prenom.toUpperCase() !== prenom.toUpperCase())) parDossier.set(numero, null);
  }
  const titulaires = [...parDossier.values()].filter((t): t is TitulaireDossier => !!t);
  return { titulaires, ecartees: ecartees + (parDossier.size - titulaires.length) };
}

/** Ajoute au registre les dossiers du tableur qui n'y sont pas encore. */
export async function chargerTableurDossiers(fichier: File): Promise<{ ajoutes: number; dejaConnus: number; ecartees: number }> {
  const { titulaires, ecartees } = titulairesDepuisTableau(tableauDepuisFichier(fichier.name, new Uint8Array(await fichier.arrayBuffer())));
  if (!titulaires.length) throw new Error("Aucun dossier lisible dans ce tableur.");
  const table = () => supabase.from("cpf_dossiers_eleves" as any) as any;
  const connus = new Set<string>();
  for (let debut = 0; ; ) {
    const { data, error } = await table().select("id,numero_dossier").order("id", { ascending: true }).range(debut, debut + 999);
    if (error) throw new Error(`Lecture du registre : ${error.message}`);
    for (const d of data ?? []) connus.add(d.numero_dossier);
    if (!data || data.length === 0) break;
    debut += data.length;
  }
  const nouveaux = titulaires.filter(t => !connus.has(t.numero_dossier));
  let ajoutes = 0;
  for (let i = 0; i < nouveaux.length; i += 500) {
    const lot = nouveaux.slice(i, i + 500).map(t => ({ ...t, source_fichier: fichier.name.slice(0, 300) }));
    const { data, error } = await table().upsert(lot, { onConflict: "numero_dossier,source_fichier", ignoreDuplicates: true }).select("id");
    if (error) throw new Error(`Enregistrement interrompu après ${ajoutes} dossier(s) : ${error.message}`);
    ajoutes += data?.length ?? 0;
  }
  return { ajoutes, dejaConnus: titulaires.length - nouveaux.length, ecartees };
}
