import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ajouterALaListe, annulerDecisionListe, appliquerListeManuelle, chargerDecisionsListe, chargerTous, chargerFc, compterAnnee, detailAnnee,
  enregistrerResultatPratique, examenPratique, retirerDeLaListe, type LigneDetail, type LigneListe,
} from "@/lib/reports/rapportActiviteDonnees";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { aujourdhuiParis } from "@/lib/comptabilite/factureDepuisVirement";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const jourFr = (iso: string | null, brut: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : brut || "—");
const LIBELLE_RESULTAT: Record<string, string> = { oui: "Admis", non: "Non admis" };

const sansAccents = (x: string | null | undefined) => (x ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
interface ListeProps {
  lignes: LigneListe[]; avecResultat?: boolean;
  /** Saisie du résultat pratique (réussi / échoué) depuis la liste. */
  onPratique?: (r: LigneListe, resultat: "oui" | "non") => void;
  actions?: (r: LigneListe) => ReactNode;
}
function ListeEleves({ lignes, avecResultat, onPratique, actions }: ListeProps) {
  if (lignes.length === 0) return <p className="text-sm text-muted-foreground">Aucun élève.</p>;
  return (
    <Table>
      <TableHeader><TableRow><TableHead>Nom</TableHead><TableHead>Prénom</TableHead><TableHead>Formation</TableHead><TableHead>Examen théorique</TableHead>{avecResultat && <TableHead>Résultat théorique</TableHead>}<TableHead>Examen pratique</TableHead><TableHead></TableHead>{actions && <TableHead></TableHead>}</TableRow></TableHeader>
      <TableBody>
        {lignes.map(r => (
          <TableRow key={r.id} data-testid="rapport-eleve">
            <TableCell className="font-medium">{(r.nom || "").toUpperCase()}</TableCell>
            <TableCell>{r.prenom}</TableCell>
            <TableCell>{r.cat}</TableCell>
            <TableCell>{jourFr(r.dateIso, r.date_examen_theorique)}</TableCell>
            {avecResultat && <TableCell>{LIBELLE_RESULTAT[(r.resultat_examen || "").toLowerCase()] ?? "—"}</TableCell>}
            <TableCell data-testid="rapport-pratique">{(() => {
              const p = examenPratique(r);
              const ton = { admis: "font-semibold text-emerald-700", non_admis: "font-semibold text-destructive", attente: "font-medium text-amber-600", aucun: "text-muted-foreground" }[p.ton];
              return <><span className={ton}>{p.libelle}</span>{p.date && <span className="block text-xs text-muted-foreground">{p.date}</span>}</>;
            })()}
              {onPratique && (
                <span className="mt-1 flex flex-wrap gap-1">
                  <Button size="sm" variant="outline" className="h-7 px-2 text-emerald-700" onClick={() => onPratique(r, "oui")}>Réussi</Button>
                  <Button size="sm" variant="outline" className="h-7 px-2 text-destructive" onClick={() => onPratique(r, "non")}>Échoué</Button>
                </span>
              )}
            </TableCell>
            <TableCell><Link className="text-primary underline" to={`/?section=crm&apprenant=${r.id}`} target="_blank" rel="noopener noreferrer">Ouvrir la fiche</Link></TableCell>
            {actions && <TableCell className="whitespace-nowrap">{actions(r)}</TableCell>}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function RapportActivitePage() {
  // Relu à chaque retour sur l'écran : un résultat complété dans une fiche sort l'élève de l'onglet « Sans résultat ».
  const { data = [], isLoading, error, refetch, isFetching } = useQuery({ queryKey: ["rapport-activite"], queryFn: chargerTous, refetchOnWindowFocus: true, refetchOnMount: "always", staleTime: 0 });
  const [detail, setDetail] = useState<{ titre: string; lignes: LigneDetail[] } | null>(null);
  const fcQ = useQuery({ queryKey: ["rapport-activite-fc"], queryFn: chargerFc });
  const [an, setAn] = useState<string>(String(new Date().getFullYear()));

  const { annees, stats, fc } = useMemo(() => compterAnnee(data, fcQ.data ?? [], an), [data, fcQ.data, an]);

  const { parCategorie, sansResultat } = useMemo(() => detailAnnee(data, an, aujourdhuiParis()), [data, an]);
  const decisionsQ = useQuery({ queryKey: ["rapport-activite-liste-manuelle"], queryFn: chargerDecisionsListe });
  const liste = useMemo(() => appliquerListeManuelle(sansResultat, data, decisionsQ.data ?? [], an), [sansResultat, data, decisionsQ.data, an]);
  const [recherche, setRecherche] = useState("");
  const [occupe, setOccupe] = useState(false);
  const trouves = useMemo(() => {
    const q = sansAccents(recherche).trim();
    if (q.length < 2) return [];
    const presents = new Set(liste.lignes.map(l => l.id));
    return data.filter(r => !presents.has(r.id) && q.split(/\s+/).every(m => sansAccents(`${r.nom} ${r.prenom}`).includes(m))).slice(0, 8);
  }, [recherche, data, liste.lignes]);
  // Chaque action est confirmée par le serveur avant de recharger la liste ; rien n'est supprimé.
  const agir = async (action: () => Promise<void>, succes: string) => {
    if (occupe) return;
    setOccupe(true);
    try { await action(); toast.success(succes); await Promise.all([refetch(), decisionsQ.refetch()]); }
    catch (e) { toast.error(`Action refusée : ${(e as Error).message}`); }
    finally { setOccupe(false); }
  };
  const nomDe = (r: { nom: string | null; prenom: string | null }) => `${(r.nom || "").toUpperCase()} ${r.prenom || ""}`.trim();
  const saisirPratique = (r: LigneListe, resultat: "oui" | "non") => {
    const actuel = (r.resultat_examen_pratique || "").toLowerCase().trim();
    if (actuel === resultat) { toast.info("Ce résultat est déjà enregistré."); return; }
    const texte = `Enregistrer « examen pratique ${resultat === "oui" ? "réussi" : "échoué"} » pour ${nomDe(r)} ?`
      + (actuel ? `\n\nLe résultat actuel (« ${examenPratique(r).libelle} ») sera remplacé.` : "")
      + (resultat === "oui" ? "\n\nComme sur l'écran Examens, l'enquête de satisfaction peut partir automatiquement (une seule fois, si l'élève y a droit)." : "");
    if (!window.confirm(texte)) return;
    void agir(() => enregistrerResultatPratique(r.id, resultat), `Examen pratique ${resultat === "oui" ? "réussi" : "échoué"} enregistré pour ${nomDe(r)}`);
  };
  const ligneChiffre = (libelle: string, c: string, lignes: LigneDetail[]) => (
    <button type="button" className="flex w-full justify-between rounded px-1 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      onClick={() => setDetail({ titre: `${libelle} — Formation ${c} ${an}`, lignes })} aria-label={`Voir les élèves : ${libelle} ${c}`}>
      <span className="underline decoration-dotted underline-offset-4">{libelle}</span><b>{lignes.length}</b>
    </button>
  );

  if (isLoading || fcQ.isLoading) return <p className="p-6 text-muted-foreground">Chargement…</p>;
  if (error || fcQ.error) return <p className="p-6 text-destructive">Erreur de lecture des données : aucune statistique affichée.</p>;

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Rapport d'activité</h1>
          <p className="text-sm text-muted-foreground">Admis / non admis à l'examen théorique par formation, et stagiaires en formation continue ayant une facture.</p>
        </div>
        <Select value={an} onValueChange={setAn}>
          <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
          <SelectContent>{annees.map(y => <SelectItem key={y} value={y}>{y}</SelectItem>)}</SelectContent>
        </Select>
      </div>

      <Tabs defaultValue="rapport">
        <TabsList>
          <TabsTrigger value="rapport">Rapport</TabsTrigger>
          <TabsTrigger value="sans-resultat" className={liste.lignes.length ? "text-destructive data-[state=active]:text-destructive" : ""}>Sans résultat ({liste.lignes.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="sans-resultat">
          <Card>
            <CardHeader>
              <CardTitle>Élèves sans résultat d'examen théorique — {an} ({liste.lignes.length})</CardTitle>
              <p className="text-sm text-muted-foreground">
                Examen de {an} déjà passé et aucun résultat saisi sur la fiche (les absents, annulés et reportés ne sont pas dans cette liste). « Retirer de la liste » ne supprime ni la fiche ni ses données, et se rattrape avec « Remettre ».
                Ouvrez la fiche pour saisir le résultat : l'élève sort de la liste dès que vous revenez sur cet écran.
              </p>
              <div><Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>{isFetching ? "Actualisation…" : "Actualiser"}</Button></div>
            </CardHeader>
            <CardContent className="space-y-4">
              {decisionsQ.error && <p className="text-sm text-destructive">Les retraits et ajouts faits à la main n'ont pas pu être lus : la liste affichée est la liste automatique.</p>}
              <div className="space-y-2 rounded-lg border p-3">
                <label htmlFor="rapport-ajout" className="text-sm font-medium">Ajouter un élève à la liste</label>
                <Input id="rapport-ajout" placeholder="Nom ou prénom…" value={recherche} onChange={e => setRecherche(e.target.value)} className="max-w-sm" />
                {recherche.trim().length >= 2 && trouves.length === 0 && <p className="text-sm text-muted-foreground">Aucun élève trouvé (ou déjà dans la liste).</p>}
                {trouves.map(r => (
                  <div key={r.id} className="flex flex-wrap items-center gap-2 text-sm" data-testid="rapport-ajout-candidat">
                    <span className="font-medium">{nomDe(r)}</span>
                    <span className="text-muted-foreground">{r.type_apprenant} — examen théorique : {r.date_examen_theorique || "non renseigné"}</span>
                    <Button size="sm" variant="outline" disabled={occupe} onClick={() => agir(async () => {
                      const retrait = (decisionsQ.data ?? []).find(d => d.apprenant_id === r.id && d.annee === an && d.action === "retire" && !d.annule_le);
                      if (retrait) await annulerDecisionListe(retrait.id); else await ajouterALaListe(r.id, an);
                      setRecherche("");
                    }, `${nomDe(r)} ajouté à la liste`)}>Ajouter</Button>
                  </div>
                ))}
              </div>
              <ListeEleves lignes={liste.lignes} onPratique={saisirPratique} actions={r => (
                <span className="flex flex-col items-start gap-1">
                  {r.decisionId && <span className="text-xs text-muted-foreground">Ajouté à la main</span>}
                  <Button size="sm" variant="ghost" className="h-7 px-2 text-destructive" disabled={occupe} aria-label={`Retirer ${nomDe(r)} de la liste`}
                    onClick={() => agir(() => (r.decisionId ? annulerDecisionListe(r.decisionId) : retirerDeLaListe(r.id, an)), `${nomDe(r)} retiré de la liste`)}>Retirer de la liste</Button>
                </span>
              )} />
              {liste.retires.length > 0 && (
                <details className="rounded-lg border p-3 text-sm" data-testid="rapport-retires">
                  <summary className="cursor-pointer font-medium">Retirés de la liste à la main ({liste.retires.length})</summary>
                  <ul className="mt-2 space-y-1">
                    {liste.retires.map(r => (
                      <li key={r.id} className="flex flex-wrap items-center gap-2">
                        <span>{nomDe(r)} — {r.cat}</span>
                        <Button size="sm" variant="outline" className="h-7 px-2" disabled={occupe} onClick={() => agir(() => annulerDecisionListe(r.decisionId!), `${nomDe(r)} remis dans la liste`)}>Remettre</Button>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="rapport" className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {["VTC", "TAXI", "TA", "VA"].map(c => {
          const s = stats[c] ?? { oui: 0, non: 0 };
          const tot = s.oui + s.non;
          return (
            <Card key={c}>
              <CardHeader><CardTitle>Formation {c}</CardTitle></CardHeader>
              <CardContent className="space-y-1 text-sm">
                {ligneChiffre("Admis", c, parCategorie[c]?.oui ?? [])}
                {ligneChiffre("Non admis", c, parCategorie[c]?.non ?? [])}
                {ligneChiffre("Total des candidats", c, [...(parCategorie[c]?.oui ?? []), ...(parCategorie[c]?.non ?? [])])}
                <div className="flex justify-between text-primary"><span>Taux de réussite</span><b>{tot ? `${((s.oui / tot) * 100).toFixed(2)} %` : "—"}</b></div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {(["FC VTC", "FC TAXI"] as const).map(c => (
        <Card key={c}>
          <CardHeader><CardTitle>Formation continue {c.replace("FC ", "")} ({fc[c].length})</CardTitle></CardHeader>
          <CardContent>
            {fc[c].length === 0 ? <p className="text-sm text-muted-foreground">Aucun stagiaire.</p> : (
              <Table>
                <TableHeader><TableRow><TableHead>Nom</TableHead><TableHead>Prénom</TableHead><TableHead>Date de début</TableHead><TableHead>Date de fin</TableHead><TableHead>Facture(s)</TableHead><TableHead></TableHead></TableRow></TableHeader>
                <TableBody>
                  {[...fc[c]].sort((a, b) => (a.debut || "").localeCompare(b.debut || "") || (a.nom || "").localeCompare(b.nom || "")).map(r => (
                    <TableRow key={r.key}>
                      <TableCell className="font-medium">{(r.nom || "").toUpperCase()}</TableCell>
                      <TableCell>{r.prenom}</TableCell>
                      <TableCell>{r.debut || "—"}</TableCell>
                      <TableCell>{r.fin || "—"}</TableCell>
                      <TableCell className="text-xs">{r.factures.join(", ")}</TableCell>
                      <TableCell><Link className="text-primary underline" to={`/?apprenant=${r.apprenantId}`}>Ouvrir la fiche</Link></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      ))}
        </TabsContent>
      </Tabs>

      <Dialog open={!!detail} onOpenChange={o => { if (!o) setDetail(null); }}>
        <DialogContent className="max-h-[85vh] max-w-4xl overflow-y-auto">
          {detail && (
            <>
              <DialogHeader>
                <DialogTitle>{detail.titre}</DialogTitle>
                <DialogDescription>{detail.lignes.length} élève{detail.lignes.length > 1 ? "s" : ""}</DialogDescription>
              </DialogHeader>
              <ListeEleves lignes={detail.lignes} avecResultat />
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
