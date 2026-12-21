import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import * as XLSX from "xlsx";
import { Download, ExternalLink, RefreshCw, Search } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getCat } from "@/lib/comptabilite/categoriesRapprochement";
import {
  FILTRES_VIDES, centimesOperation, couvertureReleves, lignesExportRecherche, lireOperationsPersonnellesRecherche, lireOperationsReleves, rechercherOperations, totauxRecherche, type FiltresReleves,
} from "@/lib/comptabilite/rechercheReleves";

const euros = (c: number) => (c / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
const dateFr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const PAS = 200;

/** Recherche dans toutes les opérations de tous les relevés de compte. Consultation seule. */
export default function RechercheReleves() {
  // Société et Personnel ne sont jamais mélangés : une seule des deux listes est lue et additionnée à la fois.
  const [type, setType] = useState<"societe" | "personnel">("societe");
  const personnel = type === "personnel";
  const { data, error, isLoading, isFetching, refetch } = useQuery({ queryKey: ["recherche-releves", type], queryFn: personnel ? lireOperationsPersonnellesRecherche : lireOperationsReleves, staleTime: 60_000 });
  const [f, setF] = useState<FiltresReleves>(FILTRES_VIDES);
  const [limite, setLimite] = useState(PAS);
  useEffect(() => setLimite(PAS), [f]);
  const operations = data ?? [];
  const couverture = useMemo(() => couvertureReleves(operations), [operations]);
  const resultats = useMemo(() => rechercherOperations(operations, f), [operations, f]);
  const totaux = useMemo(() => totauxRecherche(resultats), [resultats]);
  const maj = (p: Partial<FiltresReleves>) => setF(x => ({ ...x, ...p }));
  const exporter = () => {
    const classeur = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(classeur, XLSX.utils.json_to_sheet(lignesExportRecherche(resultats)), "Recherche relevés");
    XLSX.writeFile(classeur, personnel ? "recherche-releves-personnels.xlsx" : "recherche-releves.xlsx");
  };

  return (
    <Card>
      <CardHeader className="space-y-2">
        <CardTitle className="flex items-center gap-2 text-lg"><Search className="h-5 w-5" /> Rechercher dans tous les relevés de compte</CardTitle>
        <p className="text-sm text-muted-foreground">Tapez un nom, un mot du libellé, une référence, un montant (240 ou 19927,80) ou une date (11/03/2026, 03/2026). Plusieurs mots : l'opération doit les contenir tous. Consultation seule, rien n'est modifié.</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end gap-2">
          <div className="relative min-w-64 flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input autoFocus className="pl-9" placeholder="Nom, libellé, référence, montant, date…" value={f.texte} onChange={e => maj({ texte: e.target.value })} data-testid="recherche-releves-texte" aria-label="Rechercher dans les relevés" />
          </div>
          <Select value={type} onValueChange={v => { setType(v as "societe" | "personnel"); maj({ banque: "tous" }); }}>
            <SelectTrigger className="w-40" aria-label="Type de compte" data-testid="recherche-releves-type"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="societe">Société</SelectItem>
              <SelectItem value="personnel">Personnel</SelectItem>
            </SelectContent>
          </Select>
          <Select value={f.banque} onValueChange={banque => maj({ banque })}>
            <SelectTrigger className="w-48" aria-label="Banque"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="tous">Toutes les banques</SelectItem>
              {couverture.map(c => <SelectItem key={c.banque} value={c.banque}>{c.banque}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={f.sens} onValueChange={sens => maj({ sens: sens as FiltresReleves["sens"] })}>
            <SelectTrigger className="w-44" aria-label="Sens"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="tous">Entrées et sorties</SelectItem>
              <SelectItem value="sorties">Sorties seulement</SelectItem>
              <SelectItem value="entrees">Entrées seulement</SelectItem>
            </SelectContent>
          </Select>
          <label className="text-xs text-muted-foreground">Du<Input type="date" className="w-40" value={f.du} onChange={e => maj({ du: e.target.value })} /></label>
          <label className="text-xs text-muted-foreground">Au<Input type="date" className="w-40" value={f.au} onChange={e => maj({ au: e.target.value })} /></label>
          <Button variant="outline" onClick={() => setF(FILTRES_VIDES)}>Effacer</Button>
          <Button variant="outline" onClick={() => refetch()} disabled={isFetching} className="gap-2"><RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} /> Actualiser</Button>
          <Button variant="outline" onClick={exporter} disabled={resultats.length === 0} className="gap-2"><Download className="h-4 w-4" /> Exporter en Excel</Button>
        </div>

        {error ? (
          <p className="rounded-md border border-destructive bg-destructive/10 p-3 text-sm font-medium text-destructive" data-testid="recherche-releves-erreur">
            Les relevés n'ont pas pu être lus : la recherche est indisponible, ce n'est pas « aucun résultat ». {(error as Error).message}
          </p>
        ) : isLoading ? <p className="text-sm text-muted-foreground">Lecture de toutes les opérations…</p> : (
          <>
            <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900" data-testid="recherche-releves-couverture">
              <p className="font-semibold">{personnel ? "Comptes PERSONNELS — hors comptabilité de la société. " : ""}Recherche sur {operations.length.toLocaleString("fr-FR")} {personnel ? "lignes personnelles importées" : "opérations enregistrées"} :</p>
              <ul className="mt-1 list-disc pl-5">
                {couverture.map(c => <li key={c.banque}>{c.banque} : {c.nombre.toLocaleString("fr-FR")} opérations, du {dateFr(c.du)} au {dateFr(c.au)}</li>)}
              </ul>
              <p className="mt-1">Un relevé déposé en PDF dont les opérations n'ont pas été importées, ou une période en dehors de ces dates, n'est pas couvert : « aucun résultat » ne prouve alors pas que l'opération n'existe pas.</p>
            </div>
            <p className="text-sm font-medium" data-testid="recherche-releves-bilan">
              {resultats.length.toLocaleString("fr-FR")} opération(s) trouvée(s) — entrées {euros(totaux.entrees)} · sorties {euros(totaux.sorties)}
            </p>
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                  <tr><th className="p-2">Date</th><th className="p-2">Banque</th><th className="p-2">Libellé du relevé</th><th className="p-2 text-right">Montant</th>{!personnel && <><th className="p-2">Catégorie</th><th className="p-2">Justificatif</th><th className="p-2"></th></>}</tr>
                </thead>
                <tbody>
                  {resultats.slice(0, limite).map(o => {
                    const c = centimesOperation(o);
                    return (
                      <tr key={o.id} className="border-t align-top" data-testid="recherche-releves-ligne">
                        <td className="whitespace-nowrap p-2">{dateFr(o.date_operation)}</td>
                        <td className="p-2">{o.banque ?? "—"}</td>
                        <td className="p-2">
                          <span className="block">{o.libelle}</span>
                          {(o.reference || o.fournisseur_client || o.notes) && <span className="block text-xs text-muted-foreground">{[o.fournisseur_client, o.reference, o.notes].filter(Boolean).join(" · ")}</span>}
                        </td>
                        <td className={`whitespace-nowrap p-2 text-right font-semibold ${c < 0 ? "text-destructive" : "text-emerald-700"}`}>{euros(c)}</td>
                        {!personnel && <><td className="p-2">{o.categorie ? getCat(o.categorie).label : <span className="text-amber-700">Non classée</span>}</td>
                        <td className="p-2">{o.justificatif_id ? "Rattaché" : <span className="text-amber-700">Aucun</span>}</td>
                        <td className="p-2">
                          <a className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-primary underline underline-offset-4" target="_blank" rel="noopener noreferrer"
                            href={`/?section=comptabilite&onglet=rapprochement&transaction=${encodeURIComponent(o.id)}`}>Ouvrir dans le rapprochement <ExternalLink className="h-3 w-3" /></a>
                        </td></>}
                      </tr>
                    );
                  })}
                  {resultats.length === 0 && <tr><td colSpan={7} className="p-6 text-center text-muted-foreground">{personnel && operations.length === 0 ? "Aucune ligne personnelle n'est encore importée." : "Aucune opération ne contient ces mots dans les relevés enregistrés."}</td></tr>}
                </tbody>
              </table>
            </div>
            {resultats.length > limite && (
              <Button variant="outline" onClick={() => setLimite(l => l + PAS)}>Afficher {Math.min(PAS, resultats.length - limite)} opérations de plus ({(resultats.length - limite).toLocaleString("fr-FR")} restantes)</Button>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
