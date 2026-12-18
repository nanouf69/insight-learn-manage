import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Car, FileDown, Eye, RefreshCw, Scale } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { clauseSansCaution, conditionsDepot, coordonneesFicheLocation, coordonneesLocation, detailsVehicule, pointsVehicule, type VehiculeLocation } from "@/lib/contratLocation";
import { A_RENSEIGNER, ALERTE_ACCORD_ECRIT_ASSUREUR, EXAMENS_LOCATION, LIB_GARANTIE, OPTIONS_REMISE, VERSION_CONTRAT_LOCATION, assuranceVide, blocagesEnvoiLocation, type AssuranceLocation, type ExamenLocation, type OptionRemise, type Regime, type ResumeEnvoiLocation, type Tri } from "@/lib/contratLocationClauses";
import { assuranceDepuisPolice, statutAssuranceLocation, perimetreVide, policePourVehicule, type PerimetreValide } from "@/lib/assurancesVehicules";
import { ELEMENTS_ETAT_LIEUX, construireContratLocation, fmtDateContrat, type DonneesContratLocation, type ModeContrat } from "@/lib/contratLocationPdf";
import revueLocation from "../../../../docs/location-vehicule-revue-2026-11-12.md?raw";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LocationPdfPreview } from "./LocationPdfPreview";
import { LocationMailSignature } from "./LocationMailSignature";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { format } from "date-fns";

interface Props {
  apprenant: any;
}

const NIVEAUX_CARBURANT = ["Vide", "1/4", "1/2", "3/4", "Plein"];
// Widen the projection string to avoid recursive generated JSON path types.
const CHAMPS_BIENVENUE: string = "id,apprenant_id,completed_at,nom:donnees->>nom,prenom:donnees->>prenom,email:donnees->>email,telephone:donnees->>telephone,adresse:donnees->>adresse,code_postal:donnees->>code_postal,ville:donnees->>ville,date_naissance:donnees->>date_naissance";
type ContactRow = { id: string; apprenant_id: string; completed_at: string | null } & Record<string, unknown>;
const titre = "text-sm font-semibold text-muted-foreground uppercase tracking-wide";

export function ContratLocationSection({ apprenant }: Props) {
  return <ContratLocationForm key={apprenant.id} apprenant={apprenant} />;
}

function ContratLocationForm({ apprenant }: Props) {
  const today = format(new Date(), "yyyy-MM-dd");
  const ficheContact = coordonneesFicheLocation(apprenant, apprenant.id);
  const contactsTouched = useRef(false);
  const periodeTouched = useRef(false);
  const [sourceBienvenue, setSourceBienvenue] = useState("");
  const [lectureErreur, setLectureErreur] = useState("");
  const [vehicules, setVehicules] = useState<VehiculeLocation[]>([]);
  const [vehiculeId, setVehiculeId] = useState("");
  const [vin, setVin] = useState("");
  const [premiereImmatriculation, setPremiereImmatriculation] = useState("");
  const [controleAvant, setControleAvant] = useState("");
  const [lectureRevision, setLectureRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [revueOpen, setRevueOpen] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);

  // Client (prérempli depuis la fiche, modifiable)
  const [nomComplet, setNomComplet] = useState(ficheContact?.nomComplet ?? "");
  const [dateNaissance, setDateNaissance] = useState<string>(ficheContact?.dateNaissance ?? "");
  const [adresse, setAdresse] = useState<string>(ficheContact?.adresse ?? "");
  const [telephone, setTelephone] = useState<string>(ficheContact?.telephone ?? "");
  const [email, setEmail] = useState<string>(ficheContact?.email ?? "");
  const [numPermis, setNumPermis] = useState("");
  const [dateDelivrancePermis, setDateDelivrancePermis] = useState("");
  const [prefecturePermis, setPrefecturePermis] = useState("");

  // Examen et remise (formulaire court)
  const [examen, setExamen] = useState<ExamenLocation | "">("");
  const [dateExamen, setDateExamen] = useState("");
  const [heureExamen, setHeureExamen] = useState("");
  const [option, setOption] = useState<OptionRemise | "">("");

  // Véhicule
  const [marqueModele, setMarqueModele] = useState("Volkswagen Sharan");
  const [immatriculation, setImmatriculation] = useState("FL-511-KH");
  const [annee, setAnnee] = useState("2016");
  const [couleur, setCouleur] = useState("");
  const [kmDepart, setKmDepart] = useState("");
  const [carburantDepart, setCarburantDepart] = useState("");
  const [etatsLieux, setEtatsLieux] = useState<Record<string, { depart: string; retour: string }>>({});
  const [observationsRetour, setObservationsRetour] = useState("");
  const majEtat = (el: string, cote: "depart" | "retour", v: string) =>
    setEtatsLieux(e => ({ ...e, [el]: { depart: e[el]?.depart ?? "", retour: e[el]?.retour ?? "", [cote]: v } }));

  // Période (par défaut : le jour de l'examen ; heures convenues à la remise)
  const [dateDebut, setDateDebut] = useState(today);
  const [heureDebut, setHeureDebut] = useState("");
  const [dateFin, setDateFin] = useState(today);
  const [heureFin, setHeureFin] = useState("");

  // Prix
  const [prixLocation, setPrixLocation] = useState("");
  const [formationIncluse, setFormationIncluse] = useState(false);

  // Caution
  const [cautionRequise, setCautionRequise] = useState(true);
  const [numCheque, setNumCheque] = useState("");
  const [banque, setBanque] = useState("");

  const [tarifJournalier, setTarifJournalier] = useState("");
  // Locataire = particulier par défaut, modifiable dans les détails.
  const [regime, setRegime] = useState<Regime>("consommateur");
  const [assurance, setAssurance] = useState<AssuranceLocation>(assuranceVide);
  const majAssurance = (patch: Partial<AssuranceLocation>) => setAssurance(a => ({ ...a, ...patch }));
  const [perimetre, setPerimetre] = useState<PerimetreValide>(perimetreVide);
  const police = vehiculeId ? policePourVehicule(immatriculation) : null;
  const statutAssurance = statutAssuranceLocation(perimetre);
  const vehicule = vehicules.find(v => v.id === vehiculeId);

  // Signature
  const [lieuSignature, setLieuSignature] = useState("Lyon");
  const [dateSignature, setDateSignature] = useState(today);
  const [observations, setObservations] = useState("");
  const [generating, setGenerating] = useState(false);

  const resume: ResumeEnvoiLocation = {
    version: VERSION_CONTRAT_LOCATION,
    client: { nom: nomComplet, adresse, telephone, email },
    examen, prixTtc: prixLocation, dateExamen, heureExamen, option,
    vehicule: { duParc: !!vehiculeId, libelle: vehicule?.libelle ?? "", immatriculation: vehiculeId ? immatriculation : "" },
    police: police ? { assureur: police.assureur, numero: police.numeroPolice, validiteDebut: police.validiteDebut, validiteFin: police.validiteFin } : null,
    accordEcritAssureur: statutAssurance.niveau === "ecrit",
    depotGarantie: conditionsDepot(cautionRequise).depot,
  };
  /** Seuls ces motifs bloquent l'envoi : tout le reste est facultatif et se complète à la remise du véhicule. */
  const blocages = blocagesEnvoiLocation(resume);
  const alerteAssurance = police && statutAssurance.niveau !== "ecrit" ? ALERTE_ACCORD_ECRIT_ASSUREUR : null;

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setLectureErreur("");
    (async () => {
      try {
        const { data: auth, error: authError } = await supabase.auth.getSession();
        const owner = auth.session?.user.id;
        if (authError || !owner) throw new Error("Session administrateur requise.");
        const [welcome, fleet] = await Promise.all([
          supabase.from("apprenant_documents_completes")
            .select(CHAMPS_BIENVENUE)
            .eq("apprenant_id", apprenant.id).eq("type_document", "dossier-bienvenue")
            .not("completed_at", "is", null).order("completed_at", { ascending: false }).order("id").limit(1),
          supabase.from("renouvellements").select("id,libelle,reference,date_debut,date_echeance")
            .eq("categorie", "vehicule").order("ordre").order("id").limit(1000),
        ]);
        const { data: current } = await supabase.auth.getSession();
        if (!alive || current.session?.user.id !== owner) return;
        const errors: string[] = [];
        if (welcome.error) errors.push("Dossier de bienvenue indisponible : seules les coordonnées de la fiche apprenant sont préremplies.");
        else {
          const row = (welcome.data as unknown as ContactRow[] | null)?.[0];
          const contact = row ? coordonneesLocation({ ...row, donnees: row }, apprenant.id) : null;
          if (!contact) setSourceBienvenue("Coordonnées issues de la fiche apprenant · informations manquantes à compléter.");
          else {
            setSourceBienvenue(`Dossier de bienvenue complété le ${new Date(contact.completedAt).toLocaleString("fr-FR", { timeZone: "Europe/Paris" })} · ${contact.sourceId}`);
            if (!contactsTouched.current) {
              setNomComplet(contact.nomComplet || ficheContact?.nomComplet || "");
              setEmail(contact.email || ficheContact?.email || "");
              setTelephone(contact.telephone || ficheContact?.telephone || "");
              setAdresse(contact.adresse || ficheContact?.adresse || "");
              setDateNaissance(contact.dateNaissance || ficheContact?.dateNaissance || "");
            }
          }
        }
        if (fleet.error) errors.push("Parc indisponible : réessayez la lecture.");
        else if ((fleet.data?.length ?? 0) >= 1000) errors.push("Parc trop volumineux : lecture incomplète, sélection non disponible.");
        else setVehicules(fleet.data ?? []);
        setLectureErreur(errors.join(" "));
      } catch {
        if (alive) setLectureErreur("Lecture impossible : vérifiez votre connexion et réessayez.");
      } finally { if (alive) setLoading(false); }
    })();
    return () => { alive = false; };
  }, [apprenant.id, lectureRevision]);

  useEffect(() => () => { if (pdfUrl) URL.revokeObjectURL(pdfUrl); }, [pdfUrl]);

  const choisirExamen = (e: ExamenLocation) => { setExamen(e); setPrixLocation(String(EXAMENS_LOCATION[e].prixTtc)); };
  const choisirDateExamen = (d: string) => {
    setDateExamen(d);
    if (d && !periodeTouched.current) { setDateDebut(d); setDateFin(d); }
  };

  const choisirVehicule = (id: string) => {
    const vehicle = vehicules.find(v => v.id === id);
    if (!vehicle) return;
    const details = detailsVehicule(vehicle);
    setVehiculeId(id); setMarqueModele(details.marqueModele); setImmatriculation(details.immatriculation);
    setAnnee(details.premiereImmatriculation.slice(0, 4)); setVin(details.vin);
    setPremiereImmatriculation(details.premiereImmatriculation); setControleAvant(details.controleAvant);
    setCouleur(""); setKmDepart("");
    // Police propre au véhicule (jamais réutilisée pour un autre) ; périmètre à revalider à chaque changement.
    const p = policePourVehicule(details.immatriculation);
    setAssurance(p ? assuranceDepuisPolice(p) : assuranceVide());
    setPerimetre(perimetreVide());
  };

  const fmtDate = fmtDateContrat;
  const donnees = (): DonneesContratLocation => ({
    apprenantId: apprenant.id, nomComplet, dateNaissance, adresse, telephone, email, numPermis, dateDelivrancePermis, prefecturePermis,
    marqueModele, immatriculation, annee, vin, premiereImmatriculation, controleAvant, couleur, kmDepart, carburantDepart,
    vehicule, vehiculeChoisi: !!vehiculeId, etatsLieux, observations, observationsRetour,
    examen, dateExamen, heureExamen, option, dateDebut, heureDebut, dateFin, heureFin,
    prixLocation, formationIncluse, tarifJournalier, cautionRequise, numCheque, banque,
    regime, assurance, perimetre, police, lieuSignature, dateSignature, blocages,
  });

  const generatePDF = (preview: boolean, mode: ModeContrat) => {
    if (mode !== "brouillon" && blocages.length) { toast.error("À compléter : " + blocages.join(" ; ")); return; }
    setGenerating(true);
    try {
      const { doc, nomFichier } = construireContratLocation(donnees(), mode);
      if (preview) setPdfUrl(URL.createObjectURL(doc.output("blob")));
      else {
        doc.save(nomFichier);
        toast.success(mode === "papier" ? "Contrat à signer à la main généré (2 exemplaires à imprimer), non enregistré dans le CRM et non envoyé." : "Brouillon PDF généré, non signé et non enregistré dans le CRM.");
      }
    } catch (err: any) {
      console.error(err);
      toast.error("Erreur génération PDF : " + (err.message || ""));
    } finally {
      setGenerating(false);
    }
  };
  /** PDF figé au moment de la confirmation d'envoi ; le cadre de signature du client y reste vide. */
  const genererPdfEnvoi = () => {
    const { doc, zoneSignature } = construireContratLocation(donnees(), "envoi");
    return { pdf: doc.output("blob") as Blob, zoneSignature };
  };

  return (
    <Card className="border-border">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <Car className="w-5 h-5 text-primary" />
          Contrat de location de véhicule
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <p className="text-sm text-muted-foreground">Remplissez ces quelques champs puis envoyez le contrat au client pour signature. Permis et état des lieux se complètent à la remise du véhicule.</p>
        {loading && <p role="status">Lecture du dossier et du parc…</p>}
        {lectureErreur && <p role="alert" className="text-sm text-destructive">{lectureErreur}</p>}
        {sourceBienvenue && <p className="text-xs text-muted-foreground break-words">{sourceBienvenue}</p>}
        <Button variant="ghost" disabled={loading} onClick={() => setLectureRevision(v => v + 1)} className="gap-2"><RefreshCw className="h-4 w-4" /> Relire le dossier et le parc</Button>

        {/* ───────── Formulaire court ───────── */}
        <div className="space-y-3" onChangeCapture={() => { contactsTouched.current = true; }}>
          <h3 className={titre}>Client</h3>
          <div className="space-y-2">
            <Label htmlFor="location-nom">Nom et Prénom</Label>
            <Input id="location-nom" value={nomComplet} onChange={(e) => setNomComplet(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="location-adresse">Adresse complète</Label>
            <Input id="location-adresse" value={adresse} onChange={(e) => setAdresse(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="location-telephone">Téléphone</Label>
            <Input id="location-telephone" value={telephone} onChange={(e) => setTelephone(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="location-email">E-mail</Label>
            <Input id="location-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
        </div>

        <Separator />

        <div className="space-y-3">
          <h3 className={titre}>Examen</h3>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Type d'examen</legend>
            <div className="flex flex-col gap-2">
              {(Object.keys(EXAMENS_LOCATION) as ExamenLocation[]).map(e => (
                <Button key={e} type="button" variant={examen === e ? "default" : "outline"} aria-pressed={examen === e} className="min-h-11 justify-start" onClick={() => choisirExamen(e)}>
                  {EXAMENS_LOCATION[e].libelle} — {EXAMENS_LOCATION[e].prixTtc} € TTC
                </Button>
              ))}
            </div>
          </fieldset>
          {examen && <p className="font-semibold">Prix de la location : {prixLocation} € TTC</p>}
          <div className="space-y-2">
            <Label htmlFor="location-date-examen">Date de l'examen</Label>
            <Input id="location-date-examen" type="date" value={dateExamen} onChange={(e) => choisirDateExamen(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="location-heure-examen">Heure de l'examen</Label>
            <Input id="location-heure-examen" type="time" value={heureExamen} onChange={(e) => setHeureExamen(e.target.value)} />
          </div>
        </div>

        <Separator />

        <div className="space-y-3">
          <h3 className={titre}>Remise du véhicule</h3>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Option</legend>
            <div className="flex flex-col gap-2">
              {(Object.keys(OPTIONS_REMISE) as OptionRemise[]).map(o => (
                <Button key={o} type="button" variant={option === o ? "default" : "outline"} aria-pressed={option === o} className="min-h-11 h-auto justify-start whitespace-normal text-left py-2" onClick={() => setOption(o)}>
                  {OPTIONS_REMISE[o].titre}, {OPTIONS_REMISE[o].adresse}
                </Button>
              ))}
            </div>
          </fieldset>
        </div>

        <Separator />

        <div className="space-y-3">
          <h3 className={titre}>Véhicule du parc</h3>
          <Label htmlFor="parc-location">Choisir dans le parc</Label>
          <Select value={vehiculeId} onValueChange={choisirVehicule} disabled={loading}>
            <SelectTrigger id="parc-location"><SelectValue placeholder="Choisir un véhicule" /></SelectTrigger>
            <SelectContent>{vehicules.map(v => <SelectItem key={v.id} value={v.id}>{v.libelle}</SelectItem>)}</SelectContent>
          </Select>
          {vehiculeId && (police
            ? <p className="text-sm break-words">Assurance reprise de la police enregistrée : {police.assureur}, n° {police.numeroPolice}, valable du {police.validiteDebut.split("-").reverse().join("/")} au {police.validiteFin.split("-").reverse().join("/")}.</p>
            : <p role="alert" className="flex items-start gap-2 rounded-md border border-destructive bg-destructive/10 p-3 text-sm font-semibold text-destructive"><AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />Aucune police d'assurance enregistrée pour ce véhicule : l'envoi est bloqué. La police d'un autre véhicule n'est jamais réutilisée.</p>)}
          <p className="text-sm text-muted-foreground">Dépôt de garantie : {conditionsDepot(cautionRequise).depot} € (modifiable dans « Détails »).</p>
        </div>

        <Separator />

        <Button onClick={() => generatePDF(true, "envoi")} disabled={generating || loading || blocages.length > 0} variant="outline" className="w-full gap-2"><Eye className="w-4 h-4" /> Aperçu du contrat</Button>
        <LocationMailSignature apprenantId={apprenant.id} resume={resume} blockers={blocages} alerteAssurance={alerteAssurance} genererPdf={genererPdfEnvoi} />

        {/* ───────── Détails facultatifs : rien ici ne bloque l'envoi ───────── */}
        <details className="rounded-md border border-border">
          <summary className="cursor-pointer select-none p-3 font-semibold min-h-11">Détails (facultatif)</summary>
          <div className="space-y-6 p-3 pt-0">
            <p className="text-sm text-muted-foreground">Ces champs ne bloquent pas l'envoi. Permis et état des lieux se complètent à la remise du véhicule ; un champ laissé vide n'est jamais inventé.</p>

            <div className="space-y-3" onChangeCapture={() => { contactsTouched.current = true; }}>
              <h3 className={titre}>Locataire</h3>
              <div className="space-y-2">
                <Label>Qualité du locataire</Label>
                <Select value={regime} onValueChange={(x) => setRegime(x as Regime)}>
                  <SelectTrigger aria-label="Qualité du locataire"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="consommateur">Particulier (consommateur)</SelectItem>
                    <SelectItem value="professionnel">Professionnel</SelectItem>
                    <SelectItem value="non_determine">À préciser</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="location-naissance">Date de naissance</Label>
                <Input id="location-naissance" type="date" value={dateNaissance} onChange={(e) => setDateNaissance(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>N° de permis (catégorie B)</Label>
                <Input value={numPermis} onChange={(e) => setNumPermis(e.target.value)} placeholder="Ex : 123456789012" />
              </div>
              <div className="space-y-2">
                <Label>Date de délivrance du permis</Label>
                <Input type="date" value={dateDelivrancePermis} onChange={(e) => setDateDelivrancePermis(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Préfecture de délivrance</Label>
                <Input value={prefecturePermis} onChange={(e) => setPrefecturePermis(e.target.value)} placeholder="Ex : Lyon" />
              </div>
            </div>

            <Separator />

            <div className="space-y-3">
              <h3 className={titre}>Véhicule mis à disposition</h3>
              <ul className="text-sm text-muted-foreground space-y-1">{pointsVehicule(vehicule, dateFin).map(p => <li key={p}>{p}</li>)}</ul>
              {vehiculeId && <p className="text-sm break-words">VIN : {vin || "Non renseigné"} · 1ère immatriculation : {fmtDate(premiereImmatriculation)} · Contrôle avant : {fmtDate(controleAvant)}</p>}
              <div className="space-y-2">
                <Label>Marque / Modèle</Label>
                <Input value={marqueModele} onChange={(e) => { setMarqueModele(e.target.value); setVehiculeId(""); setVin(""); setPremiereImmatriculation(""); setControleAvant(""); }} placeholder="Ex : Peugeot 308" />
              </div>
              <div className="space-y-2">
                <Label>Immatriculation</Label>
                <Input value={immatriculation} onChange={(e) => { setImmatriculation(e.target.value); setVehiculeId(""); setVin(""); setPremiereImmatriculation(""); setControleAvant(""); }} placeholder="AA-123-BB" />
              </div>
              <div className="space-y-2">
                <Label>Année de mise en circulation</Label>
                <Input value={annee} onChange={(e) => setAnnee(e.target.value)} placeholder="2022" />
              </div>
              <div className="space-y-2">
                <Label>Couleur</Label>
                <Input value={couleur} onChange={(e) => setCouleur(e.target.value)} placeholder="Noir" />
              </div>
              <div className="space-y-2">
                <Label>Kilométrage au départ (km)</Label>
                <Input value={kmDepart} onChange={(e) => setKmDepart(e.target.value)} placeholder="45000" />
              </div>
              <div className="space-y-2">
                <Label>Niveau de carburant au départ</Label>
                <Select value={carburantDepart} onValueChange={setCarburantDepart}>
                  <SelectTrigger><SelectValue placeholder="À la remise du véhicule" /></SelectTrigger>
                  <SelectContent>
                    {NIVEAUX_CARBURANT.map(n => <SelectItem key={n} value={n}>{n}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <Separator />

            <div className="space-y-3">
              <h3 className={titre}>État des lieux (départ / retour)</h3>
              <p className="text-xs text-muted-foreground">Laisser vide pour remplir à la main sur le papier, à la remise du véhicule. Kilométrage et carburant reprennent les valeurs ci-dessus si vides.</p>
              {ELEMENTS_ETAT_LIEUX.map((el, i) => (
                <div key={el} className="space-y-2 rounded-md border border-border p-3">
                  <p className="text-sm font-medium">{el}</p>
                  <Label htmlFor={`edl-dep-${i}`}>État au départ</Label>
                  <Input id={`edl-dep-${i}`} value={etatsLieux[el]?.depart ?? ""} onChange={(e) => majEtat(el, "depart", e.target.value)} placeholder="Ex. : RAS, rayure légère…" />
                  <Label htmlFor={`edl-ret-${i}`}>État au retour</Label>
                  <Input id={`edl-ret-${i}`} value={etatsLieux[el]?.retour ?? ""} onChange={(e) => majEtat(el, "retour", e.target.value)} />
                </div>
              ))}
              <div className="space-y-2">
                <Label>Observations état des lieux (départ)</Label>
                <Textarea value={observations} onChange={(e) => setObservations(e.target.value)} placeholder="Rayures, impacts, accessoires..." rows={3} />
              </div>
              <Label htmlFor="edl-obs-retour">Observations au retour</Label>
              <Textarea id="edl-obs-retour" value={observationsRetour} onChange={(e) => setObservationsRetour(e.target.value)} />
            </div>

            <Separator />

            <div className="space-y-3" onChangeCapture={() => { periodeTouched.current = true; }}>
              <h3 className={titre}>Durée et période de location</h3>
              <p className="text-xs text-muted-foreground">Par défaut : le jour de l'examen. Heures laissées vides = « heure convenue à la remise ».</p>
              <div className="space-y-2">
                <Label>Date de début</Label>
                <Input type="date" value={dateDebut} onChange={(e) => setDateDebut(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Heure de début</Label>
                <Input type="time" value={heureDebut} onChange={(e) => setHeureDebut(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Date de fin</Label>
                <Input type="date" value={dateFin} onChange={(e) => setDateFin(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Heure de fin</Label>
                <Input type="time" value={heureFin} onChange={(e) => setHeureFin(e.target.value)} />
              </div>
            </div>

            <Separator />

            <div className="space-y-3">
              <h3 className={titre}>Prix et caution</h3>
              <div className="space-y-2">
                <Label>Prix de location TTC (€)</Label>
                <Input value={prixLocation} onChange={(e) => setPrixLocation(e.target.value)} placeholder="150" />
              </div>
              <div className="flex items-center gap-2">
                <Checkbox id="formationIncluse" checked={formationIncluse} onCheckedChange={(c) => setFormationIncluse(!!c)} />
                <Label htmlFor="formationIncluse" className="cursor-pointer">Formation incluse</Label>
              </div>
              <Tabs value={cautionRequise ? "avec" : "sans"} onValueChange={v => setCautionRequise(v === "avec")}>
                <TabsList className="grid w-full grid-cols-2"><TabsTrigger value="avec">Avec caution</TabsTrigger><TabsTrigger value="sans">Sans caution</TabsTrigger></TabsList>
              </Tabs>
              <p className="font-semibold">Dépôt de garantie : {conditionsDepot(cautionRequise).depot} €</p>
              {!cautionRequise && <p className="text-sm text-muted-foreground">{clauseSansCaution()}</p>}
              <p className="text-sm text-muted-foreground">Le dépôt n'est ni une franchise ni un plafond de responsabilité. Aucun reçu, échéancier ou paiement n'est créé.</p>
              <div className="space-y-2">
                <Label htmlFor="tarifJournalier">Tarif journalier TTC (€) – base de l'indemnité de retard</Label>
                <Input id="tarifJournalier" value={tarifJournalier} onChange={(e) => setTarifJournalier(e.target.value)} />
              </div>
              {cautionRequise && (
                <>
                  <div className="space-y-2">
                    <Label>N° du chèque de caution (500 €)</Label>
                    <Input value={numCheque} onChange={(e) => setNumCheque(e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label>Banque</Label>
                    <Input value={banque} onChange={(e) => setBanque(e.target.value)} />
                  </div>
                </>
              )}
            </div>

            <Separator />

            {vehiculeId && police && (
              <div className="rounded-md border border-border p-3 text-sm space-y-2">
                <h3 className={titre}>Accord d'AXA pour la location</h3>
                <p>Police {police.assureur} n° {police.numeroPolice}. Usage déclaré : {police.usageDeclare}.</p>
                <div className="space-y-2">
                  <Label htmlFor="ref-axa">Référence de la confirmation écrite de l'assureur (courrier/mail)</Label>
                  <Input id="ref-axa" value={perimetre.referenceConfirmation} onChange={e => setPerimetre(x => ({ ...x, referenceConfirmation: e.target.value }))} />
                  <label className="flex items-start gap-2 min-h-11 cursor-pointer"><Checkbox checked={perimetre.confirmationAssureurRecue} onCheckedChange={c => setPerimetre(x => ({ ...x, confirmationAssureurRecue: c === true }))} className="mt-1" /><span>Confirmation écrite reçue et vérifiée</span></label>
                </div>
                <label className="flex items-start gap-2 min-h-11 cursor-pointer"><Checkbox checked={perimetre.accordOralDeclare} onCheckedChange={c => setPerimetre(x => ({ ...x, accordOralDeclare: c === true }))} className="mt-1" /><span>Accord ORAL de l'assureur déclaré (imprimé tel quel, jamais présenté comme écrit)</span></label>
                {perimetre.accordOralDeclare && <>
                  <div className="space-y-2"><Label htmlFor="oral-date">Date de l'accord oral</Label><Input id="oral-date" type="date" value={perimetre.dateAccordOral} onChange={e => setPerimetre(x => ({ ...x, dateAccordOral: e.target.value }))} /></div>
                  <div className="space-y-2"><Label htmlFor="oral-qui">Interlocuteur AXA (facultatif)</Label><Input id="oral-qui" value={perimetre.interlocuteurAccordOral} onChange={e => setPerimetre(x => ({ ...x, interlocuteurAccordOral: e.target.value }))} /></div>
                </>}
                <p className="font-medium">Statut imprimé : {statutAssurance.texte}</p>
                {([["avecMoniteur", "Conduite avec moniteur seulement"], ["formation", "Usage formation couvert"], ["usageProfessionnel", "Usage professionnel couvert"], ["locationPayante", "Location payante couverte"]] as const).map(([k, l]) => (
                  <TriChoix key={k} label={`${l} (selon la confirmation AXA)`} value={perimetre[k]} onChange={t => setPerimetre(x => ({ ...x, [k]: t }))} />
                ))}
              </div>
            )}

            <div className="space-y-3">
              <h3 className={titre}>Annexe 1 – Détail de l'assurance</h3>
              <p className="text-sm text-muted-foreground">Prérempli depuis la police enregistrée du véhicule choisi. Recopiez uniquement l'attestation et les conditions de l'assureur ; un champ vide reste « {A_RENSEIGNER} ».</p>
              {([["assureur","Assureur"],["numeroPolice","N° de police"],["conducteursAutorises","Conducteurs autorisés"],["plafondRc","Plafond responsabilité civile"],["plafonds","Autres plafonds"],["contactSinistre","Contact sinistre"]] as const).map(([k, l]) => (
                <div key={k} className="space-y-2"><Label htmlFor={`as-${k}`}>{l}</Label><Input id={`as-${k}`} value={assurance[k]} onChange={e => majAssurance({ [k]: e.target.value } as Partial<AssuranceLocation>)} /></div>
              ))}
              <div className="space-y-2"><Label htmlFor="as-debut">Validité – début</Label><Input id="as-debut" type="date" value={assurance.validiteDebut} onChange={e => majAssurance({ validiteDebut: e.target.value })} /></div>
              <div className="space-y-2"><Label htmlFor="as-fin">Validité – fin</Label><Input id="as-fin" type="date" value={assurance.validiteFin} onChange={e => majAssurance({ validiteFin: e.target.value })} /></div>
              {([["locationPayanteAutorisee","Location payante expressément autorisée par l'assureur"],["usageFormationExamenAutorise","Usage formation / examen autorisé par l'assureur"]] as const).map(([k, l]) => (
                <TriChoix key={k} label={l} value={assurance[k]} onChange={t => majAssurance({ [k]: t } as Partial<AssuranceLocation>)} />
              ))}
              {(Object.keys(LIB_GARANTIE) as (keyof typeof LIB_GARANTIE)[]).map(k => (
                <div key={k} className="space-y-2">
                  <TriChoix label={`Garantie ${LIB_GARANTIE[k]}`} value={assurance.garanties[k]} onChange={t => setAssurance(a => ({ ...a, garanties: { ...a.garanties, [k]: t } }))} />
                  {k !== "assistance" && assurance.garanties[k] === true && (
                    <div className="space-y-2"><Label htmlFor={`fr-${k}`}>Franchise {LIB_GARANTIE[k]} par sinistre</Label>
                      <Input id={`fr-${k}`} value={assurance.franchises[k]} onChange={e => setAssurance(a => ({ ...a, franchises: { ...a.franchises, [k]: e.target.value } }))} /></div>
                  )}
                </div>
              ))}
              <div className="space-y-2"><Label htmlFor="as-excl">Exclusions opposables au locataire</Label><Textarea id="as-excl" rows={3} value={assurance.exclusions} onChange={e => majAssurance({ exclusions: e.target.value })} /></div>
              <div className="space-y-2"><Label htmlFor="as-dem">Démarches et délais de déclaration</Label><Textarea id="as-dem" rows={2} value={assurance.demarchesDelais} onChange={e => majAssurance({ demarchesDelais: e.target.value })} /></div>
            </div>

            <Separator />

            <div className="space-y-3">
              <h3 className={titre}>Date et lieu du contrat</h3>
              <div className="space-y-2">
                <Label>Lieu</Label>
                <Input value={lieuSignature} onChange={(e) => setLieuSignature(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Date de signature</Label>
                <Input type="date" value={dateSignature} onChange={(e) => setDateSignature(e.target.value)} />
              </div>
            </div>

            <Separator />

            <div className="space-y-3">
              <h3 className={titre}>Version papier et brouillon</h3>
              <Button onClick={() => generatePDF(false, "papier")} disabled={generating || loading || blocages.length > 0} variant="outline" className="w-full gap-2"><FileDown className="w-4 h-4" /> Télécharger le contrat à signer à la main (PDF)</Button>
              <Button variant="outline" onClick={() => generatePDF(true, "brouillon")} disabled={generating || loading} className="w-full gap-2"><Eye className="w-4 h-4" /> Aperçu du brouillon PDF</Button>
              <Button variant="outline" onClick={() => generatePDF(false, "brouillon")} disabled={generating || loading} className="w-full gap-2">
                <FileDown className="w-4 h-4" />
                {generating ? "Génération..." : "Télécharger le brouillon de location (PDF)"}
              </Button>
              <Button variant="outline" onClick={() => setRevueOpen(true)} className="w-full gap-2"><Scale className="h-4 w-4" /> Revue juridique du contrat</Button>
            </div>
          </div>
        </details>

        <Dialog open={revueOpen} onOpenChange={setRevueOpen}>
          <DialogContent className="max-w-4xl max-h-[90dvh] overflow-y-auto"><DialogHeader><DialogTitle>Revue juridique — non publiée</DialogTitle></DialogHeader><pre className="whitespace-pre-wrap break-words text-sm font-sans">{revueLocation}</pre></DialogContent>
        </Dialog>
        <Dialog open={!!pdfUrl} onOpenChange={open => { if (!open) setPdfUrl(null); }}>
          <DialogContent className="max-w-5xl h-[90dvh] flex flex-col"><DialogHeader><DialogTitle>Aperçu du PDF de location</DialogTitle></DialogHeader>{pdfUrl && <LocationPdfPreview url={pdfUrl} />}</DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}

function TriChoix({ label, value, onChange }: { label: string; value: Tri; onChange: (t: Tri) => void }) {
  return (
    <fieldset className="space-y-1">
      <legend className="text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {([[true, "Oui"], [false, "Non"], [null, "À renseigner"]] as const).map(([t, l]) => (
          <Button key={l} type="button" size="sm" variant={value === t ? "default" : "outline"} aria-pressed={value === t} className="min-h-11" onClick={() => onChange(t)}>{l}</Button>
        ))}
      </div>
    </fieldset>
  );
}
