// « Mot de passe oublié » demandé depuis la page de connexion : même lien de 48 h que les mails d'accès
// (demande du 21/12/2026). La réponse au navigateur est toujours la même, qu'un compte existe ou non.
import { estEmailValide } from "./email-valide.ts";

export interface CompteOubli { id: string; email: string; bloque: boolean; dernierLien: string | null }
export interface DepsOubli {
  compte(email: string): Promise<CompteOubli | null>;
  /** Lien de 48 h pour ce compte. */
  lien(email: string): Promise<string>;
  envoyer(email: string, lien: string): Promise<void>;
  /** Message de refus si un lien vient d'être envoyé, sinon null. */
  tropRecent(dernierLien: string | null): string | null;
}

export type IssueOubli = "envoye" | "adresse_invalide" | "sans_compte" | "compte_bloque" | "deja_envoye";

/** Un seul mail par compte et par délai ; jamais de mail à un compte désactivé ou inconnu. */
export async function demanderLienOubli(deps: DepsOubli, emailBrut: unknown): Promise<IssueOubli> {
  const email = typeof emailBrut === "string" ? emailBrut.trim().toLowerCase() : "";
  if (!email || email.length > 254 || !estEmailValide(email)) return "adresse_invalide";
  const compte = await deps.compte(email);
  if (!compte) return "sans_compte";
  if (compte.bloque) return "compte_bloque";
  if (deps.tropRecent(compte.dernierLien)) return "deja_envoye";
  await deps.envoyer(compte.email, await deps.lien(compte.email));
  return "envoye";
}
