import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import logoImage from "@/assets/logo-ftransport.png";
import { REFERENTIEL } from "@/lib/referentielProgramme";
import { PRATIQUE_PHYSIQUE } from "@/lib/jalonsPonderes";
import {
  agendaAutomatique, calendrierSession, ecartSessionProgramme, heuresFormuleVtc, heuresPlages, HEURES_PRATIQUE, modulesElearning, sessionsExamen, sessionsPratique,
  type FormationProgramme, type SessionPublique,
} from "@/lib/programmeCalendrierDevis";

export interface ProgrammeDevisInput {
  formation: { id: string; label: string; designation: string; agrement: string };
  programme: FormationProgramme;
  session: SessionPublique | null;
  sessions: SessionPublique[];
  /** Erreur de lecture des sessions : jamais traitée comme « aucune session ». */
  erreurLecture?: boolean;
}

const t = (s: string) => (s || "").replace(/[’‘]/g, "'").replace(/[–—]/g, "-").replace(/…/g, "...").replace(/\u00a0|\u202f/g, " ");
const dateLongue = (iso: string) => format(new Date(`${iso}T12:00:00`), "EEEE d MMMM yyyy", { locale: fr });
const hm = (min: number) => `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`;
const h = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2).replace(".", ",")} h`;

export interface ResultatProgramme { doc: jsPDF; manquants: string[] }

export function buildProgrammeCalendrierPDF(input: ProgrammeDevisInput): ResultatProgramme {
  const { formation, programme: p, session } = input;
  const doc = new jsPDF();
  const manquants: string[] = [];
  const W = doc.internal.pageSize.getWidth();
  let y = 12;
  try { doc.addImage(logoImage, "PNG", 14, 8, 40, 14); } catch { /* logo facultatif */ }
  doc.setFontSize(9).setTextColor(90);
  doc.text(t("Ftransport - 86 route de Genas 69003 Lyon"), W - 14, 12, { align: "right" });
  doc.text(t(`Agrément ${formation.agrement}`), W - 14, 17, { align: "right" });
  y = 32;
  doc.setTextColor(20).setFontSize(15).setFont("helvetica", "bold");
  doc.text(t("Programme détaillé et calendrier"), 14, y); y += 7;
  doc.setFontSize(11).setFont("helvetica", "normal");
  doc.splitTextToSize(t(formation.designation), W - 28).forEach((l: string) => { doc.text(l, 14, y); y += 5; });
  doc.setFontSize(8).setTextColor(110);
  doc.text(t(`Document indicatif édité le ${format(new Date(), "dd/MM/yyyy")} - joint au devis, sans valeur d'inscription.`), 14, y + 1);
  y += 7; doc.setTextColor(20);

  const titre = (s: string) => {
    if (y > 260) { doc.addPage(); y = 18; }
    y += 3; doc.setFont("helvetica", "bold").setFontSize(11.5).text(t(s), 14, y); y += 6; doc.setFont("helvetica", "normal");
  };
  const para = (s: string) => {
    doc.setFontSize(9.5);
    doc.splitTextToSize(t(s), W - 28).forEach((l: string) => { if (y > 280) { doc.addPage(); y = 18; } doc.text(l, 14, y); y += 4.6; });
    y += 1.5;
  };
  const table = (head: string[], body: string[][], foot?: string[]) => {
    autoTable(doc, {
      startY: y + 2, head: [head.map(t)], body: body.map((r) => r.map(t)), foot: foot ? [foot.map(t)] : undefined, showFoot: "lastPage",
      styles: { fontSize: 8.8, cellPadding: 1.6 }, headStyles: { fillColor: [30, 58, 138] }, footStyles: { fillColor: [226, 232, 240], textColor: 20 },
      margin: { left: 14, right: 14 }, theme: "grid",
    });
    y = (doc as any).lastAutoTable.finalY + 6;
  };

  // 1. Modules et durées
  titre("1. Modules et durées");
  if (p.mode === "elearning") {
    const m = modulesElearning(p.filiere);
    table(["Module", "Durée prévisionnelle"], m.lignes.map((l) => [l.intitule, hm(l.minutes)]), ["Durée totale", hm(m.totalMinutes)]);
    if (!m.coherent) manquants.push("Total des modules différent du total de la formation");
    para("Durées prévisionnelles du tableau des jalons de la plateforme : elles indiquent le temps de travail attendu, pas des heures réellement effectuées.");
  } else if (p.mode === "pratique") {
    table(["Module", "Durée"], [["Formation pratique en véhicule à double commande", "6 h en groupe ou 3 h en solo"]]);
    para("Répartition des modules susceptible d'être modifiée par le centre.");
  } else {
    const heuresSession = session ? calendrierSession(session, p.filiere).heuresAttendues : null;
    // VTC présentiel : la durée vient de la formule (Journée 66 h / Soir 46 h), jamais d'une session qui la contredit.
    const formule = heuresFormuleVtc(p);
    const theorie = formule ? formule.theorie : heuresSession ?? (p.filiere === "ta" || p.filiere === "va" ? 30 : p.filiere === "taxi" ? 90 : 60);
    const intitules = modulesElearning(p.filiere).lignes.filter((l) => l.moduleId !== PRATIQUE_PHYSIQUE && !/examens blancs/i.test(l.intitule)).map((l) => [l.intitule]);
    table(["Modules enseignés"], [...intitules, ["Formation pratique en véhicule à double commande"]]);
    table(["Partie", "Durée"], [["Formation théorique en salle", h(theorie)], ["Formation pratique", h(HEURES_PRATIQUE)]], ["Durée totale", h(theorie + HEURES_PRATIQUE)]);
    para("Répartition des modules sur l'agenda et durées indicatives : susceptibles d'être modifiées par le centre.");
  }

  // 2. Modalités d'enseignement
  titre("2. Modalités d'enseignement");
  if (p.mode === "elearning") para("Plateforme de cours en ligne accessible 24h/24 et 7j/7 pendant 3 mois à compter de l'inscription, avec cours, exercices, bilans et examens blancs. Une formation pratique de 6 h complète le parcours.");
  else if (p.mode === "pratique") para("Formation pratique : 3 h en solo ou 6 h en groupe, mise à disposition du véhicule à double commande le jour de l'examen pratique.");
  else para(p.soir ? "Cours en salle le soir de 17h à 21h (4 h par soirée), puis formation pratique de 6 h." : "Cours en salle du lundi au vendredi, de 9h à 12h et de 13h à 16h (6 h par jour). Formation pratique le samedi, de 9h à 12h et de 13h à 16h (6 h).");
  if (session?.lieu) para(`Lieu : ${session.lieu}`);

  // 3. Calendrier
  const ecart = session && !input.erreurLecture ? ecartSessionProgramme(session, p) : null;
  titre("3. Calendrier");
  para("Emploi du temps susceptible d'être modifié.");
  if (input.erreurLecture) { para("Les sessions n'ont pas pu être lues : calendrier indisponible, à demander au centre."); manquants.push("Lecture des sessions impossible"); }
  else if (p.mode !== "presentiel") para(p.mode === "elearning" ? "Formation à distance : pas de calendrier en salle. Date de la journée pratique : Date à définir." : "Date de la journée pratique : Date à définir.");
  if (!input.erreurLecture && p.mode !== "presentiel") para("La date de l’entraînement pratique est susceptible d’être modifiée.");
  else if (!session) { para("Aucune session réelle sélectionnée : calendrier à confirmer."); manquants.push("Session non sélectionnée"); }
  else if (ecart) {
    para(`Session incompatible avec la formule : ${ecart}. Calendrier non édité, à confirmer par le centre.`);
    manquants.push(`Session incompatible : ${ecart}`);
  }
  else {
    para(`Session : ${session.nom}, du ${dateLongue(session.date_debut)} au ${dateLongue(session.date_fin)}.`);
    const c = calendrierSession(session, p.filiere);
    const auto = c.jours.length === 0 ? agendaAutomatique(session, p.filiere, p.soir) : null;
    if (p.filiere === "va") {
      para("30 h de théorie en e-learning (pas d'agenda en salle pour la théorie).");
      table(["Date", "Type", "Horaires", "Heures", "Cumul"], [["Date à définir", "Pratique (au centre)", "09:00-12:00 / 13:00-16:00", h(HEURES_PRATIQUE), h(30 + HEURES_PRATIQUE)]], ["Total", "", "", "", h(30 + HEURES_PRATIQUE)]);
      para("La date de l’entraînement pratique est susceptible d’être modifiée.");
    } else if (auto && auto.valide) {
      titre("Agenda détaillé jour par jour");
      table(["Date", "Type", "Horaires", "Heures", "Cumul"], auto.lignes.map((l) => [l.nature === "Pratique" ? "Date à définir" : l.jour ? dateLongue(l.jour) : "Date à confirmer par le centre", l.nature === "Pratique" ? "Pratique (au centre)" : "Théorie", l.plages.map((x) => `${x.debut}-${x.fin}`).join(" / "), h(l.heures), h(l.cumul)]), ["Total", "", "", "", h(auto.total)]);
      para("Agenda susceptible d'être modifié : les dates peuvent être décalées en dehors de ces périodes.");
      para("La date de l’entraînement pratique est susceptible d’être modifiée.");
    } else if (auto) {
      para(`Avertissement : agenda jour par jour non édité. ${auto.anomalies.join(" ; ")}.`);
      manquants.push(...auto.anomalies.map((a) => `Agenda : ${a}`));
    } else if (c.valide) {
      const lignes = [...c.jours.map((j) => ({ ...j, lib: "Cours" })), ...c.pratique.map((j) => ({ ...j, lib: "Pratique" }))].sort((a, b) => a.jour.localeCompare(b.jour));
      table(["Date", "Contenu", "Horaires", "Heures"], lignes.map((j) => [j.lib === "Pratique" ? "Date à définir" : dateLongue(j.jour), j.lib, j.plages.map((x) => `${x.debut}-${x.fin}`).join(" / "), h(j.heures)]), ["Total", "", "", h(c.heuresSaisies + c.heuresPratique)]);
      if (c.pratique.length) para("La date de l’entraînement pratique est susceptible d’être modifiée.");
      para("Agenda susceptible d'être modifié : les dates peuvent être décalées en dehors de ces périodes.");
    } else {
      para(`Calendrier journalier à confirmer : ${c.anomalies.join(" ; ")}.`);
      manquants.push(...c.anomalies.map((a) => `Calendrier : ${a}`));
    }
  }
  const calPratique = session && p.mode === "presentiel" && !input.erreurLecture && !ecart ? calendrierSession(session, p.filiere) : null;
  const agendaUtilise = !!(calPratique && calPratique.jours.length === 0 && session && (p.filiere === "va" || agendaAutomatique(session, p.filiere, p.soir).valide));
  if (agendaUtilise) {
    // journée pratique déjà dans l'agenda détaillé
  } else if (calPratique && !calPratique.valide && calPratique.pratique.length) {
    const j = calPratique.pratique[0];
    para(`Journée pratique (6 h) : Date à définir, ${j.plages.map((x) => `${x.debut}-${x.fin}`).join(" / ")}.`); para("La date de l’entraînement pratique est susceptible d’être modifiée.");
  } else if (calPratique && calPratique.valide && calPratique.pratique.length) {
    // déjà présente dans le calendrier journalier
  } else if (calPratique && !calPratique.pratique.length) {
    para("Journée pratique (6 h) : Date à définir."); para("La date de l’entraînement pratique est susceptible d’être modifiée.");
  } else {
    const pratiques = sessionsPratique(input.sessions, p.filiere).filter((s) => !session || s.date_debut >= session.date_fin);
    if (pratiques.length) {
      const s = pratiques[0];
      const jour = s.jours.find((j) => j.nature !== "examen");
      const plages = jour && heuresPlages(jour.plages) ? jour.plages.map((x) => `${x.debut}-${x.fin}`).join(" / ") : s.heure_debut && s.heure_fin ? `${s.heure_debut}-${s.heure_fin}` : "horaires à confirmer";
      para(`Stage pratique prévu : Date à définir, ${plages}${s.lieu ? `, ${s.lieu}` : ""}.`); para("La date de l’entraînement pratique est susceptible d’être modifiée.");
    } else { para("Stage pratique : Date à définir."); para("La date de l’entraînement pratique est susceptible d’être modifiée."); }
  }

  // 4. Examen
  titre("4. Modalités d'examen");
  para("Examen organisé par la Chambre de Métiers et de l'Artisanat (CMA) : épreuves théoriques puis épreuve pratique.");
  para(/examen/.test(formation.id) ? "Frais d'inscription à l'examen CMA compris dans le prix du devis." : "Frais d'examen non compris : inscription et règlement directement auprès de la CMA.");
  const examens = sessionsExamen(input.sessions).filter((s) => !session || s.date_debut >= session.date_fin).slice(0, 3);
  if (examens.length) table(["Prochaine date d'examen théorique", "Horaires", "Lieu"], examens.map((s) => [dateLongue(s.date_debut), s.heure_debut && s.heure_fin ? `${s.heure_debut}-${s.heure_fin}` : "à confirmer", s.lieu || "à confirmer"]));
  else { para("Date d'examen : à confirmer."); manquants.push("Date d'examen"); }
  para("Détail des épreuves (durées, coefficients, notes éliminatoires) : à confirmer selon la réglementation CMA en vigueur.");
  manquants.push("Détail officiel des épreuves d'examen");

  // 5. Référentiel (programme officiel publié sur ftransport.fr)
  const ref = REFERENTIEL[p.filiere === "taxi" || p.filiere === "ta" ? "taxi" : "vtc"]
    .filter((sec) => p.mode !== "pratique" || /pratique/i.test(sec.titre));
  titre("5. Programme et référentiel de connaissances");
  ref.forEach((sec) => {
    if (y > 265) { doc.addPage(); y = 18; }
    doc.setFont("helvetica", "bold").setFontSize(10); doc.splitTextToSize(t(sec.titre), W - 28).forEach((l: string) => { doc.text(l, 14, y + 2); y += 4.8; });
    y += 1.5; doc.setFont("helvetica", "normal");
    sec.groupes.forEach((g) => {
      if (g.sousTitre) { if (y > 275) { doc.addPage(); y = 18; } doc.setFont("helvetica", "italic").setFontSize(9.5).text(t(g.sousTitre), 16, y); y += 5; doc.setFont("helvetica", "normal"); }
      g.items.forEach((it) => para(`- ${it}`));
    });
  });

  if (manquants.length) {
    titre("Éléments à confirmer");
    [...new Set(manquants)].forEach((m) => para(`- ${m}`));
  }
  return { doc, manquants: [...new Set(manquants)] };
}
