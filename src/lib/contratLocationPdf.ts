/**
 * Construction du PDF du contrat de location (brouillon, version papier, version envoyée pour signature).
 * Ne lit ni n'écrit aucune donnée : tout vient du formulaire. Aucune signature n'est fabriquée.
 */
import jsPDF from "jspdf";
import { format } from "date-fns";
import { pointsVehicule, type VehiculeLocation } from "./contratLocation";
import {
  A_RENSEIGNER, EXAMENS_LOCATION, OPTIONS_REMISE, VERSION_CONTRAT_LOCATION, annexeAssurance, annexePieces, articleDepot, articleDommages,
  articleLitiges, articleRestitution, articleVol, clauseAssuranceArticle10,
  type AssuranceLocation, type ExamenLocation, type OptionRemise, type Regime, type ZoneSignature,
} from "./contratLocationClauses";
import { lignesAnnexePolice, statutAssuranceLocation, type PerimetreValide, type PoliceVehicule } from "./assurancesVehicules";

export const ELEMENTS_ETAT_LIEUX = [
  "Carrosserie avant", "Carrosserie arrière", "Flanc gauche", "Flanc droit", "Toit", "Vitres",
  "Jantes / Pneus", "Intérieur / sièges", "Tableau de bord", "Coffre",
  "Documents bord (CI + carte grise + assurance)", "Niveau carburant", "Kilométrage",
];
export const A_LA_REMISE = "À compléter à la remise du véhicule";

/** brouillon = non signable ; papier = à imprimer et signer à la main ; envoi = figé puis signé par lien personnel. */
export type ModeContrat = "brouillon" | "papier" | "envoi";

export interface DonneesContratLocation {
  apprenantId: string;
  nomComplet: string; dateNaissance: string; adresse: string; telephone: string; email: string;
  numPermis: string; dateDelivrancePermis: string; prefecturePermis: string;
  marqueModele: string; immatriculation: string; annee: string; vin: string; premiereImmatriculation: string; controleAvant: string;
  couleur: string; kmDepart: string; carburantDepart: string;
  vehicule: VehiculeLocation | undefined; vehiculeChoisi: boolean;
  etatsLieux: Record<string, { depart: string; retour: string }>; observations: string; observationsRetour: string;
  examen: ExamenLocation | ""; dateExamen: string; heureExamen: string; option: OptionRemise | "";
  dateDebut: string; heureDebut: string; dateFin: string; heureFin: string;
  prixLocation: string; formationIncluse: boolean; tarifJournalier: string;
  cautionRequise: boolean; numCheque: string; banque: string;
  regime: Regime; assurance: AssuranceLocation; perimetre: PerimetreValide; police: PoliceVehicule | null;
  lieuSignature: string; dateSignature: string;
  /** Motifs affichés sur le brouillon uniquement. */
  blocages: string[];
}

export const fmtDateContrat = (v: string) => {
  if (!v) return "............................";
  const d = new Date(v);
  return isNaN(d.getTime()) ? v : format(d, "dd/MM/yyyy");
};

export function construireContratLocation(d: DonneesContratLocation, mode: ModeContrat): { doc: jsPDF; zoneSignature: ZoneSignature | null; nomFichier: string } {
  const final = mode !== "brouillon";
  const envoi = mode === "envoi";
  const fmtDate = fmtDateContrat;
  const statutAssurance = statutAssuranceLocation(d.perimetre);
  const ctxClauses = { avecCaution: d.cautionRequise, regime: d.regime, tarifJournalier: d.tarifJournalier, assurance: d.assurance };
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 15;
  let y = margin;
  let zoneSignature: ZoneSignature | null = null;

  const addFooter = () => {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(7);
    doc.setTextColor(120);
    doc.text(
      final
        ? `Contrat de location FTRANSPORT SERVICES PRO – 86 route de Genas, 69003 Lyon – Version ${VERSION_CONTRAT_LOCATION} – Page ${doc.getNumberOfPages()}${envoi ? "" : " – Paraphe : ____"}`
        : "BROUILLON NON SIGNABLE | FTRANSPORT SERVICES PRO",
      pageW / 2, pageH - 8, { align: "center" },
    );
    doc.setTextColor(0);
  };
  const checkPage = (needed = 10) => {
    if (y + needed > pageH - 20) { addFooter(); doc.addPage(); y = margin; }
  };
  const h1 = (txt: string) => { checkPage(12); doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.text(txt, margin, y); y += 7; };
  const h2 = (txt: string) => { checkPage(8); doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.text(txt, margin, y); y += 5; };
  const para = (txt: string, opts: { bold?: boolean; size?: number } = {}) => {
    doc.setFont("helvetica", opts.bold ? "bold" : "normal");
    doc.setFontSize(opts.size ?? 9);
    for (const line of doc.splitTextToSize(txt, pageW - 2 * margin)) { checkPage(5); doc.text(line, margin, y); y += 4.5; }
  };
  const kv = (label: string, value: string) => {
    checkPage(6);
    doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.text(label, margin, y);
    doc.setFont("helvetica", "normal");
    const lines = doc.splitTextToSize(value || "............................", pageW - 2 * margin - 65);
    doc.text(lines[0], margin + 65, y); y += 5;
    for (const extra of lines.slice(1)) { checkPage(5); doc.text(extra, margin + 65, y); y += 5; }
  };
  const article = (art: { titre: string; paragraphes: string[] }) => { h1(art.titre); art.paragraphes.forEach(x => para(x)); y += 4; };
  /** Champ complété à la remise du véhicule : jamais bloquant, jamais inventé. */
  const aLaRemise = (v: string) => v || (final ? A_LA_REMISE : "");

  // ── En-tête ──
  doc.setFont("helvetica", "bold"); doc.setFontSize(14);
  doc.text("FTRANSPORT SERVICES PRO", pageW / 2, y, { align: "center" });
  y += 5;
  doc.setFont("helvetica", "normal"); doc.setFontSize(8);
  doc.text("SASU | SIRET 82346156100016 | NDA 84 69 15114 69 | 86 route de Genas, 69003 Lyon | contact@ftransport.fr", pageW / 2, y, { align: "center" });
  y += 8;
  doc.setDrawColor(30, 58, 138); doc.setLineWidth(0.5); doc.line(margin, y, pageW - margin, y);
  y += 6;

  h1("CONTRAT DE LOCATION DE VÉHICULE");
  if (envoi) {
    para(`Contrat établi le ${fmtDate(d.dateSignature)} à ${d.lieuSignature} – Version ${VERSION_CONTRAT_LOCATION}. Signature électronique du locataire depuis son lien personnel ; permis de conduire et état des lieux de départ contradictoire complétés et signés à la remise des clés.`, { bold: true });
    if (d.police) para(`Assurance : ${statutAssurance.texte}`, { bold: statutAssurance.niveau !== "ecrit" });
  } else if (final) {
    para(`Contrat établi le ${fmtDate(d.dateSignature)} à ${d.lieuSignature} – Version ${VERSION_CONTRAT_LOCATION}. Signature manuscrite des deux parties sur chaque exemplaire ; état des lieux de départ contradictoire signé avant la remise des clés.`, { bold: true });
    if (d.police) para(`Assurance : ${statutAssurance.texte}`, { bold: statutAssurance.niveau !== "ecrit" });
  } else {
    para(`BROUILLON NON SIGNABLE – Aucun envoi, paiement ni signature. Version ${VERSION_CONTRAT_LOCATION}.`, { bold: true });
    if (d.blocages.length) para(`Éléments manquants avant envoi : ${d.blocages.join(" ; ")}.`);
  }
  doc.setFont("helvetica", "italic"); doc.setFontSize(9);
  doc.text("Réservé à l'usage exclusif des candidats aux examens Chauffeur Taxi (RS5635) et VTC (RS5637)", margin, y);
  y += 8;

  // ── Article 1 ──
  h1("ARTICLE 1 – PARTIES AU CONTRAT");
  h2("1.1 – Le Loueur");
  kv("Raison sociale :", "FTRANSPORT SERVICES PRO (SASU)");
  kv("SIRET :", "82346156100016");
  kv("Adresse :", "86 route de Genas, 69003 Lyon");
  kv("Représentant :", "M. Guenichi Naoufal, Gérant");
  y += 3;
  h2("1.2 – Le Locataire");
  kv("Nom et Prénom :", d.nomComplet);
  if (d.dateNaissance || !final) kv("Date de naissance :", fmtDate(d.dateNaissance));
  kv("Adresse :", d.adresse);
  kv("Téléphone :", d.telephone);
  kv("E-mail :", d.email);
  kv("N° de permis (cat. B) :", aLaRemise(d.numPermis));
  kv("Date de délivrance :", d.dateDelivrancePermis ? fmtDate(d.dateDelivrancePermis) : aLaRemise(""));
  kv("Préfecture délivrance :", aLaRemise(d.prefecturePermis));
  y += 2;
  para(final ? "Le permis B valide et les conditions du conducteur sont vérifiés par le loueur à la remise du véhicule ; à défaut de permis valide, le véhicule n'est pas remis." : "À confirmer avant signature : permis B valide et vérification des conditions du conducteur. Ce brouillon ne vaut ni certification ni autorisation du locataire.");
  y += 4;

  // ── Article 2 ──
  h1("ARTICLE 2 – VÉHICULE MIS À DISPOSITION");
  kv("Marque / Modèle :", d.marqueModele);
  kv("Immatriculation :", d.immatriculation);
  kv("Année de mise en circulation :", d.annee);
  kv("VIN :", d.vin);
  kv("Première immatriculation :", fmtDate(d.premiereImmatriculation));
  kv("Contrôle avant (registre) :", fmtDate(d.controleAvant));
  para(pointsVehicule(d.vehicule, d.dateFin).join(" "));
  kv("Couleur :", aLaRemise(d.couleur));
  kv("Kilométrage au départ :", d.kmDepart ? `${d.kmDepart} km` : aLaRemise(""));
  kv("Niveau de carburant départ :", aLaRemise(d.carburantDepart));
  y += 2;
  para("Un état des lieux contradictoire (procès-verbal) sera établi lors de la remise et de la restitution du véhicule. Cet état des lieux est annexé au présent contrat et en fait partie intégrante.");
  y += 4;

  // ── Article 3 ──
  h1("ARTICLE 3 – DURÉE ET PÉRIODE DE LOCATION");
  if (d.examen) kv("Examen pratique :", EXAMENS_LOCATION[d.examen].libelle);
  if (d.dateExamen) kv("Date et heure de l'examen :", `${fmtDate(d.dateExamen)}${d.heureExamen ? ` à ${d.heureExamen}` : ""}`);
  kv("Début de location :", `${fmtDate(d.dateDebut)}${d.heureDebut ? ` à ${d.heureDebut}` : " – heure convenue à la remise"}`);
  kv("Fin de location / restitution :", `${fmtDate(d.dateFin)}${d.heureFin ? ` à ${d.heureFin}` : " – heure convenue à la remise"}`);
  y += 2;
  para(d.option
    ? `Remise et restitution – ${OPTIONS_REMISE[d.option].clause} La restitution intervient dans les conditions prévues à l'article 8.`
    : "Le véhicule doit être restitué à l'adresse suivante : FTRANSPORT SERVICES PRO – 86 route de Genas, 69003 Lyon, dans les conditions prévues à l'article 8.");
  y += 4;

  // ── Article 4 ──
  h1("ARTICLE 4 – PRIX ET MODALITÉS DE PAIEMENT");
  h2("4.1 – Prix de la location");
  kv("Prix de location (TTC) :", d.prixLocation ? `${d.prixLocation} € TTC` : "");
  kv("Formation incluse :", d.formationIncluse ? "Oui" : "Non");
  kv("Forfait kilométrique inclus :", "100 km");
  kv("Kilomètre supplémentaire :", "0,30 € TTC / km");
  kv("Tarif journalier (base retard) :", d.tarifJournalier ? `${d.tarifJournalier} € TTC` : A_RENSEIGNER);
  y += 2;
  h2("4.2 – Modalités de paiement");
  para("Le paiement est dû au plus tard le jour de la prise en charge du véhicule, par chèque, espèces ou virement bancaire. Aucun départ ne sera autorisé sans paiement intégral préalable.");
  y += 4;

  article(articleDepot(ctxClauses));
  if (d.cautionRequise) { kv("N° du chèque de dépôt :", aLaRemise(d.numCheque)); kv("Banque :", aLaRemise(d.banque)); y += 2; }
  article(articleDommages(ctxClauses));
  article(articleVol(ctxClauses));
  article(articleRestitution(ctxClauses));

  h1("ARTICLE 9 – UTILISATION DU VÉHICULE");
  para("La location est strictement réservée à l'usage suivant : passage de l'examen pratique de chauffeur de taxi et/ou VTC. Toute autre utilisation est formellement interdite.");
  para("Il est interdit :");
  para("• de confier le véhicule à un tiers non mentionné au présent contrat ;");
  para("• de sortir du territoire métropolitain français sans accord écrit préalable ;");
  para("• d'utiliser le véhicule à des fins commerciales ou lucratives autres que celles prévues ci-dessus ;");
  para("• de fumer ou de transporter des animaux dans le véhicule ;");
  para("• de conduire sous l'emprise de l'alcool ou de toute substance psychoactive.");
  y += 4;

  h1("ARTICLE 10 – CARBURANT, CONTRAVENTIONS ET ASSURANCE");
  para(`Le véhicule est remis avec un niveau de carburant indiqué à l'état des lieux. Il doit être restitué avec le même niveau. En cas de restitution avec un niveau inférieur, le coût du carburant manquant, majoré de 10 € de frais de service, sera ${d.cautionRequise ? "déduit du dépôt sur justificatifs ou facturé séparément" : "facturé séparément sur justificatifs, sans prélèvement ni préautorisation de caution"}.`);
  para("Les contraventions relatives à des infractions commises pendant la location sont à la charge du locataire ; le loueur peut le désigner comme conducteur auprès de l'autorité compétente (Code de la route, art. L121-6), sans frais de gestion forfaitaires.");
  para(clauseAssuranceArticle10(statutAssurance.niveau === "ecrit"));
  y += 4;

  h1("ARTICLE 12 – PROTECTION DES DONNÉES PERSONNELLES (RGPD)");
  para("Les informations collectées dans le cadre du présent contrat font l'objet d'un traitement informatique par FTRANSPORT SERVICES PRO, responsable de traitement.");
  para("Ces données sont utilisées exclusivement dans le cadre de la gestion des contrats de location et de la relation pédagogique. Base légale : exécution du contrat et obligations légales (comptables et fiscales). Destinataires : services internes, assureur, autorités sur réquisition. Durée : 5 ans à compter de la fin du contrat (prescription civile, Code civil art. 2224), 10 ans pour les pièces comptables ; les copies de permis et pièces d'identité sont supprimées dès la fin de la vérification sauf litige en cours.");
  para("Conformément au Règlement (UE) 2016/679, le locataire dispose d'un droit d'accès, de rectification, d'effacement, de limitation, de portabilité et d'opposition en écrivant à contact@ftransport.fr, ainsi que du droit d'introduire une réclamation auprès de la CNIL (www.cnil.fr).");
  y += 4;

  article(articleLitiges(ctxClauses));

  // ── Signatures ──
  checkPage(70);
  h1("SIGNATURES");
  const colW = (pageW - 2 * margin - 10) / 2;
  if (envoi) {
    para("Le locataire signe spécifiquement ce contrat, par voie électronique, depuis son lien personnel. Aucune signature d'un autre document n'est réutilisée.");
    para(`Contrat établi par le loueur à ${d.lieuSignature}, le ${fmtDate(d.dateSignature)}, et adressé au locataire pour signature.`);
    y += 8;
    doc.setFont("helvetica", "bold"); doc.setFontSize(10);
    doc.text("Le LOUEUR", margin, y); doc.text("Le LOCATAIRE", margin + colW + 10, y);
    y += 5;
    doc.setFont("helvetica", "normal"); doc.setFontSize(9);
    doc.text("FTRANSPORT SERVICES PRO", margin, y); doc.text(d.nomComplet || "Nom et Prénom", margin + colW + 10, y);
    y += 4;
    doc.text("Guenichi Naoufal, Gérant", margin, y);
    doc.setFont("helvetica", "italic"); doc.setFontSize(8);
    doc.text("(Signature électronique)", margin + colW + 10, y);
    y += 3;
    // Cadre réservé à la signature électronique du locataire : laissé vide dans le contrat figé.
    zoneSignature = { page: doc.getNumberOfPages(), x: margin + colW + 10, y, w: colW, h: 24 };
    doc.setDrawColor(150); doc.setLineWidth(0.2); doc.rect(zoneSignature.x, zoneSignature.y, zoneSignature.w, zoneSignature.h);
    y += 24 + 14;
  } else {
    para(final ? "Chaque partie signe spécifiquement ce contrat. Aucune signature d’un autre document n’est réutilisée." : "Brouillon : aucune signature transférée. Une signature spécifique au contrat de location est nécessaire.");
    para(`Fait en deux exemplaires originaux, à ${d.lieuSignature}, le ${fmtDate(d.dateSignature)}.`);
    y += 8;
    doc.setFont("helvetica", "bold"); doc.setFontSize(10);
    doc.text("Le LOUEUR", margin, y); doc.text("Le LOCATAIRE", margin + colW + 10, y);
    y += 5;
    doc.setFont("helvetica", "normal"); doc.setFontSize(9);
    doc.text("FTRANSPORT SERVICES PRO", margin, y); doc.text(`${d.nomComplet || "Nom et Prénom"}`, margin + colW + 10, y);
    y += 4;
    doc.text("Guenichi Naoufal, Gérant", margin, y);
    y += 4;
    doc.setFont("helvetica", "italic"); doc.setFontSize(8);
    doc.text("(Signature précédée de la mention", margin, y); doc.text("(Signature précédée de la mention", margin + colW + 10, y);
    y += 3.5;
    doc.text('manuscrite « Bon pour accord »)', margin, y); doc.text('manuscrite « Bon pour accord »)', margin + colW + 10, y);
    y += 25;
    doc.setDrawColor(0);
    doc.line(margin, y, margin + colW - 5, y); doc.line(margin + colW + 10, y, pageW - margin, y);
  }

  // ── Annexe 2 : état des lieux ──
  addFooter(); doc.addPage(); y = margin;
  h1("ANNEXE 2 – ÉTATS DES LIEUX CONTRADICTOIRES (DÉPART ET RETOUR)");
  para(`${envoi ? "À compléter et signer à la remise puis à la restitution du véhicule. " : ""}Photographies horodatées à joindre (faces, intérieur, compteur, jauge). Chaque partie paraphe et signe le départ et le retour ; une réserve peut être formulée dans les observations.`);
  y += 2;
  doc.setFont("helvetica", "normal"); doc.setFontSize(9);
  doc.text(`Véhicule : ${d.marqueModele || "................"} | Immatriculation : ${d.immatriculation || "................"} | Date : ${fmtDate(d.dateDebut)}`, margin, y);
  y += 8;
  const tableX = margin, colElW = 80, colStateW = (pageW - 2 * margin - colElW) / 2, rowH = 9;
  doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setFillColor(230, 230, 240);
  doc.rect(tableX, y, colElW, rowH, "F"); doc.rect(tableX + colElW, y, colStateW, rowH, "F"); doc.rect(tableX + colElW + colStateW, y, colStateW, rowH, "F");
  doc.text("Élément", tableX + 2, y + 6); doc.text("État au départ", tableX + colElW + 2, y + 6); doc.text("État au retour", tableX + colElW + colStateW + 2, y + 6);
  y += rowH;
  doc.setFont("helvetica", "normal"); doc.setDrawColor(0);
  for (const el of ELEMENTS_ETAT_LIEUX) {
    checkPage(rowH + 2);
    doc.rect(tableX, y, colElW, rowH); doc.rect(tableX + colElW, y, colStateW, rowH); doc.rect(tableX + colElW + colStateW, y, colStateW, rowH);
    doc.text(el, tableX + 2, y + 6);
    const dep = d.etatsLieux[el]?.depart || (el === "Kilométrage" && d.kmDepart ? `${d.kmDepart} km` : el === "Niveau carburant" ? d.carburantDepart : "");
    const ret = d.etatsLieux[el]?.retour || "";
    if (dep) doc.text(doc.splitTextToSize(dep, colStateW - 4)[0], tableX + colElW + 2, y + 6);
    if (ret) doc.text(doc.splitTextToSize(ret, colStateW - 4)[0], tableX + colElW + colStateW + 2, y + 6);
    y += rowH;
  }
  y += 6;
  const pointilles = "...............................................................................................................................";
  h2("Observations au départ :");
  doc.setFont("helvetica", "normal"); doc.setFontSize(9);
  for (const line of doc.splitTextToSize(d.observations || pointilles, pageW - 2 * margin)) { checkPage(5); doc.text(line, margin, y); y += 5; }
  y += 4;
  h2("Observations au retour :");
  doc.setFont("helvetica", "normal"); doc.setFontSize(9);
  if (d.observationsRetour.trim()) {
    for (const line of doc.splitTextToSize(d.observationsRetour, pageW - 2 * margin)) { checkPage(5); doc.text(line, margin, y); y += 5; }
  } else { doc.text(pointilles, margin, y); y += 5; doc.text(pointilles, margin, y); }
  y += 12;
  checkPage(40);
  doc.setFont("helvetica", "bold"); doc.setFontSize(10);
  doc.text("Le LOUEUR", margin, y); doc.text("Le LOCATAIRE", margin + colW + 10, y);
  y += 5;
  doc.setFont("helvetica", "normal"); doc.setFontSize(9);
  doc.text("FTRANSPORT SERVICES PRO", margin, y); doc.text(d.nomComplet || "Nom et Prénom", margin + colW + 10, y);
  y += 25;
  doc.line(margin, y, margin + colW - 5, y); doc.line(margin + colW + 10, y, pageW - margin, y);

  // ── Annexes 1 et 3 ──
  addFooter(); doc.addPage(); y = margin;
  if (d.police) article({ titre: `ANNEXE 1 bis – POLICE ${d.police.assureur} N° ${d.police.numeroPolice} (${d.police.immatriculation})`, paragraphes: lignesAnnexePolice(d.police, d.perimetre) });
  else if (d.vehiculeChoisi) para("Aucune police enregistrée pour ce véhicule : annexe assurance à compléter avec sa propre police.");
  article(annexeAssurance(d.assurance));
  article(annexePieces(d.cautionRequise));
  addFooter();

  const nom = (d.nomComplet || "locataire").replace(/[^A-Za-z0-9-]+/g, "_");
  const nomFichier = final ? `Contrat_location_${nom}_${d.immatriculation}_${d.dateDebut}.pdf` : `Brouillon_location_${d.apprenantId}_${crypto.randomUUID()}.pdf`;
  return { doc, zoneSignature, nomFichier };
}
