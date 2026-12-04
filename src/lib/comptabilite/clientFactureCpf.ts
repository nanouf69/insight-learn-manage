/** Full invoice client label verified against the live CRM on 2026-12-04.
 * No reliable client UUID/SIRET exists on these historical rows. Never invent one.
 */
export function perimetreClientCpf(f: { client_nom?: string | null; type_financement?: string | null }): "cdc" | "autre" | "a_verifier" {
  const libelle = (f.client_nom ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").trim().replace(/\s+/g, " ").toUpperCase();
  if (libelle === "CAISSE DES DEPOTS ET CONSIGNATIONS") return "cdc";
  if (!libelle || /CAISSE|DEPOT|\bCDC\b/.test(libelle)) return "a_verifier";
  return "autre";
}