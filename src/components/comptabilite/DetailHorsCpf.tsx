import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { DetailHorsCpfAnnee, TotauxDetailHorsCpf } from "@/lib/comptabilite/detailHorsCpf";
import { CATEGORIES_HORS_CPF, LIBELLES_HORS_CPF, type CategorieHorsCpf } from "@/lib/comptabilite/financeursHorsCpf";

const euros = (c: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(c / 100);
const jour = (d: string | null) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "—");

export default function DetailHorsCpf({ details }: { details: DetailHorsCpfAnnee[] }) {
  const [params, setParams] = useSearchParams();
  const filtre = params.get("financeur") ?? "toutes";
  const categorie = CATEGORIES_HORS_CPF.includes(filtre as CategorieHorsCpf) ? filtre as CategorieHorsCpf : "toutes";
  const totaux = useMemo(() => {
    const parCategorie = Object.fromEntries(
      CATEGORIES_HORS_CPF.map(c => [c, { facture: 0, encaisse: 0 }]),
    ) as Record<CategorieHorsCpf, TotauxDetailHorsCpf>;
    const total = { facture: 0, encaisse: 0 };
    for (const detail of details) {
      for (const c of CATEGORIES_HORS_CPF) {
        parCategorie[c].facture += detail.totauxCategories[c].facture;
        parCategorie[c].encaisse += detail.totauxCategories[c].encaisse;
      }
      total.facture += detail.total.facture;
      total.encaisse += detail.total.encaisse;
    }
    return { parCategorie, total };
  }, [details]);

  const changerFiltre = (valeur: string) => {
    setParams(previous => {
      const suivant = new URLSearchParams(previous);
      if (valeur === "toutes") suivant.delete("financeur");
      else suivant.set("financeur", valeur);
      return suivant;
    }, { replace: true });
  };

  return (
    <Card data-testid="detail-hors-cpf">
      <CardHeader>
        <CardTitle className="text-lg">Détail Hors CPF</CardTitle>
        <CardDescription>
          Contrôle du classement par financeur. Facturé = factures émises dans l'année ; encaissé = paiements reçus dans l'année.
          Une facture réglée une autre année apparaît donc dans les deux années, avec seulement le montant concerné.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="max-w-sm space-y-1">
          <Label htmlFor="filtre-financeur">Filtrer par catégorie</Label>
          <Select value={categorie} onValueChange={changerFiltre}>
            <SelectTrigger id="filtre-financeur" aria-label="Filtrer par catégorie">
              <SelectValue placeholder="Toutes les catégories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="toutes">Toutes les catégories</SelectItem>
              {CATEGORIES_HORS_CPF.map(c => <SelectItem key={c} value={c}>{LIBELLES_HORS_CPF[c]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {CATEGORIES_HORS_CPF.map(c => (
            <div key={c} className={`rounded-lg border p-3 ${categorie === c ? "border-primary" : ""}`} data-testid={`total-categorie-${c}`}>
              <p className="text-sm font-medium">{LIBELLES_HORS_CPF[c]}</p>
              <p className="text-sm tabular-nums mt-1">Facturé : {euros(totaux.parCategorie[c].facture)}</p>
              <p className="text-sm tabular-nums text-muted-foreground">Encaissé : {euros(totaux.parCategorie[c].encaisse)}</p>
            </div>
          ))}
          <div className="rounded-lg border-2 border-primary/40 p-3" data-testid="total-detail-hors-cpf">
            <p className="text-sm font-medium">Total Hors CPF</p>
            <p className="text-sm tabular-nums mt-1 font-semibold">Facturé : {euros(totaux.total.facture)}</p>
            <p className="text-sm tabular-nums font-semibold">Encaissé : {euros(totaux.total.encaisse)}</p>
          </div>
        </div>

        <div className="space-y-3">
          {[...details].reverse().map(detail => {
            const lignes = categorie === "toutes" ? detail.lignes : detail.lignes.filter(l => l.categorie === categorie);
            if (categorie !== "toutes" && lignes.length === 0) return null;
            const totalFiltre = lignes.reduce((t, l) => ({
              facture: t.facture + l.montantFacture,
              encaisse: t.encaisse + l.montantEncaisse,
            }), { facture: 0, encaisse: 0 });
            return (
              <details key={detail.annee} className="rounded-lg border" data-testid={`detail-hors-cpf-${detail.annee}`}>
                <summary className="cursor-pointer p-3 font-medium">
                  {detail.annee} — {lignes.length} ligne{lignes.length > 1 ? "s" : ""} · Facturé {euros(totalFiltre.facture)} · Encaissé {euros(totalFiltre.encaisse)}
                </summary>
                <div className="border-t p-3 overflow-x-auto">
                  {lignes.length === 0 ? <p className="text-sm text-muted-foreground">Aucune facture Hors CPF pour cette année.</p> : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>N° facture</TableHead><TableHead>Date</TableHead><TableHead>Client</TableHead>
                          <TableHead>Apprenant</TableHead><TableHead>Catégorie</TableHead>
                          <TableHead className="text-right">Montant facturé</TableHead><TableHead className="text-right">Montant encaissé</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {lignes.map(l => (
                          <TableRow key={`${detail.annee}-${l.id}`}>
                            <TableCell className="font-medium whitespace-nowrap">{l.numero}</TableCell>
                            <TableCell className="whitespace-nowrap">{jour(l.date)}</TableCell>
                            <TableCell>{l.client}</TableCell>
                            <TableCell>{l.apprenant}</TableCell>
                            <TableCell><Badge variant="secondary" className="font-normal whitespace-nowrap">{LIBELLES_HORS_CPF[l.categorie]}</Badge></TableCell>
                            <TableCell className="text-right tabular-nums whitespace-nowrap">{euros(l.montantFacture)}</TableCell>
                            <TableCell className="text-right tabular-nums whitespace-nowrap">{euros(l.montantEncaisse)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                      <TableFooter>
                        <TableRow>
                          <TableCell colSpan={5} className="font-semibold">Total affiché</TableCell>
                          <TableCell className="text-right tabular-nums font-semibold">{euros(totalFiltre.facture)}</TableCell>
                          <TableCell className="text-right tabular-nums font-semibold">{euros(totalFiltre.encaisse)}</TableCell>
                        </TableRow>
                      </TableFooter>
                    </Table>
                  )}
                </div>
              </details>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
