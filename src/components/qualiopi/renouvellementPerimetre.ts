// Exclusions nominatives confirmées par le dirigeant ; aucune suppression historique.
export function personneRenouvelable(nom: string): boolean {
  return !["rimtouil", "touilrim", "rayanajili", "ajilirayan"].includes(
    nom.toLowerCase().replace(/[^a-z]/g, ""),
  );
}