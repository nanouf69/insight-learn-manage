import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { construireJournal, type Ecriture, type SourcesEtats, type TransactionEtat } from "@/lib/comptabilite/etats/journal";
import { calculerEtats } from "@/lib/comptabilite/etats/etats";
import { avecCategorie, avecCompte, avecFacture, choixParDefaut, demandeClassement, erreurChoix, lignesSemblables, motsLibelle, propositionRattachement } from "@/lib/comptabilite/etats/rattachementDirect";

// Données fictives uniquement ; aucun accès au serveur.
const t = (id: string, date: string, montant: number, libelle: string, categorie: string | null = null, extra: Partial<TransactionEtat> = {}): TransactionEtat => ({
  id, date_operation: date, libelle, montant, banque: "BNP Paribas", reference: null, categorie, created_at: "2026-02-01T10:00:00Z", source: "import_csv", ...extra,
});
const base = (p: Partial<SourcesEtats> = {}): SourcesEtats => ({
  factures: [], traces: [], paiementsClients: [], apprenants: [], analysesCredits: [], facturesFournisseurs: [], paiementsFournisseurs: [], notesFrais: [], releves: [], classements: [], regles: [], ecrituresManuelles: [],
  transactions: [
    // Trois décisions identiques par libellé, puis une opération sans catégorie : comptée par analogie.
    ...[1, 2, 3].map(i => t(`l${i}`, `2026-0${i}-05`, -25, "CB LOGICIEL FICTIF ABONNEMENT", "abonnement_logiciel")),
    t("l4", "2026-04-05", -25, "CB LOGICIEL FICTIF ABONNEMENT"),
    ...[1, 2, 3].map(i => t(`r${i}`, `2026-0${i}-07`, -18.5, "CB TRAITEUR FICTIF LYON", "repas")),
    t("r4", "2026-04-07", -18.5, "CB TRAITEUR FICTIF LYON"),
    ...[1, 2, 3].map(i => t(`u${i}`, `2026-0${i}-09`, -300, "PRLV COTISATION FICTIVE", "urssaf")),
    t("u4", "2026-04-09", -300, "PRLV COTISATION FICTIVE"),
    ...[1, 2, 3].map(i => t(`p${i}`, `2026-0${i}-11`, -800, "VIR PRESTATAIRE DUPONTEL", "prestations_service")),
    t("p4", "2026-04-11", -800, "VIR PRESTATAIRE DUPONTEL"),
  ],
  ...p,
});
const avecFactureFournisseur = () => base({ facturesFournisseurs: [{ id: "ff", fournisseur: "Dupontel Conseil", montant: 800, statut: "en_attente", date_facture: "2026-03-28", mois_annee: null, date_paiement: null, numero_facture: "D-12" }] });
const X = { debut: "2026-01-01", fin: "2026-12-31", arrete: "2026-12-31" };
const prop = (s: SourcesEtats, id: string) => { const j = construireJournal(s); return propositionRattachement(j.ecritures.find(e => e.id === `banque:${id}`)!, s, j.ecritures)!; };

describe("Rattachement direct — opérations en attente (non classées)", () => {
  const s = () => base({ transactions: [
    t("a1", "2026-01-02", -32766.3, "VIREMENT SEPA EMIS MOTIF PRESTATIONS BEN FICTIF ACADEMY"),
    t("a2", "2026-01-03", -120, "PAIEMENT CB COMMERCE FICTIF"),
    t("a3", "2026-01-04", -900, "PRLV LOYER FICTIF"),
    t("a4", "2026-01-05", 250, "VIR RECU INCONNU FICTIF"),
  ] });
  it("propose une action sur chaque opération en attente, sans jamais la rendre validable d'office en lot", () => {
    const deux = prop(s(), "a1");
    expect(deux).toMatchObject({ origine: "attente", compte: "", options: ["611", "401"], aChoisir: true, sansAmbiguite: false, montant: 3276630, datePaiement: "2026-01-02" });
    expect(prop(s(), "a2")).toMatchObject({ origine: "attente", compte: "", options: [], aChoisir: true, indication: null });
    expect(prop(s(), "a3")).toMatchObject({ origine: "attente", compte: "6132", options: ["6132"], aChoisir: false, sansAmbiguite: false });
    expect(prop(s(), "a4")).toMatchObject({ origine: "attente", compte: "", aChoisir: true });
    expect(erreurChoix(deux, choixParDefaut(deux), "2026-12-21")).toBe("Choisissez un compte du plan comptable.");
  });
  it("le compte choisi part dans le même classement, et l'opération sort du compte d'attente", () => {
    const src = s(), p = prop(src, "a1");
    const d = demandeClassement(p, avecCompte(choixParDefaut(p), "611"), "op-a");
    expect(d).toEqual({ operationId: "op-a", transactionId: "a1", lignes: [{ compte: "611", montant: "32766.30" }], dateRattachement: null, regleCle: null, categorie: null,
      note: "Rattachement direct — compte proposé confirmé — sans justificatif rattaché" });
    const apres = construireJournal({ ...src, classements: [{ id: "c", transaction_id: "a1", lignes: d.lignes, date_rattachement: null, note: d.note, cree_le: "2026-12-21T10:00:00Z", annule_le: null }] });
    expect(apres.ecritures.find(e => e.id === "banque:a1")!.lignes.some(l => l.compte === "4711")).toBe(false);
    expect(propositionRattachement(apres.ecritures.find(e => e.id === "banque:a1")!, src, apres.ecritures)).toBeNull();
  });
});

describe("Rattachement direct — propositions (calcul)", () => {
  it("préremplit compte, catégorie et date du paiement d'après les décisions passées", () => {
    expect(prop(base(), "l4")).toMatchObject({ transactionId: "l4", compte: "651", categorie: "abonnement_logiciel", decisions: 3, datePaiement: "2026-04-05", montant: 2500, sansAmbiguite: true, justificatif: false });
    expect(prop(base(), "r4")).toMatchObject({ compte: "6257", categorie: "repas", sansAmbiguite: true });
    expect(choixParDefaut(prop(base(), "l4"))).toEqual({ compte: "651", categorie: "abonnement_logiciel", date: "2026-04-05", factureId: null });
  });
  it("ne propose rien pour une opération déjà validée (catégorie, règle, classement) ", () => {
    const s = base(), j = construireJournal(s);
    expect(propositionRattachement(j.ecritures.find(e => e.id === "banque:l1")!, s, j.ecritures)).toBeNull();
    expect(j.constats.find(c => c.cle === "classements_deduits")).toMatchObject({ nb: 4 });
  });
  it("proposition à confirmer : catégorie avec réserve, ou facture fournisseur compatible → jamais validable en lot d'office", () => {
    expect(prop(base(), "u4")).toMatchObject({ compte: "645", sansAmbiguite: false });
    expect(prop(base(), "u4").reserve).toMatch(/cotisation payée/);
    const p = prop(avecFactureFournisseur(), "p4");
    expect(p.factures).toEqual([{ id: "ff", fournisseur: "Dupontel Conseil", numero: "D-12", date: "2026-03-28", montant: 80000 }]);
    expect(p.sansAmbiguite).toBe(false);
  });
  it("facture compatible : jamais sur le montant seul, ni si elle est déjà réglée", () => {
    const autreNom = base({ facturesFournisseurs: [{ id: "ff", fournisseur: "Martin Conseil", montant: 800, statut: "en_attente", date_facture: "2026-03-28", mois_annee: null, date_paiement: null, numero_facture: "M-1" }] });
    expect(prop(autreNom, "p4").factures).toEqual([]);
    const reglee = base({ facturesFournisseurs: [{ id: "ff", fournisseur: "Dupontel Conseil", montant: 800, statut: "paye", date_facture: "2026-03-28", mois_annee: null, date_paiement: "2026-03-30", numero_facture: "D-12" }] });
    expect(prop(reglee, "p4").factures).toEqual([]);
  });
  it("demande d'enregistrement : même classement que la file « À vérifier », sans HT/TVA ni justificatif inventé", () => {
    const p = prop(base(), "l4");
    const d = demandeClassement(p, choixParDefaut(p), "op-1");
    expect(d).toEqual({ operationId: "op-1", transactionId: "l4", lignes: [{ compte: "651", montant: "25.00" }], dateRattachement: null, regleCle: null, categorie: "abonnement_logiciel",
      note: "Rattachement direct — catégorie « abonnement_logiciel » — proposition confirmée (3 décisions identiques) — sans justificatif rattaché" });
    expect(Object.keys(d)).not.toContain("justificatifId");
    const modifie = demandeClassement(p, { ...avecCompte(choixParDefaut(p), "6064"), date: "2026-03-31" }, "op-2");
    expect(modifie).toMatchObject({ lignes: [{ compte: "6064", montant: "25.00" }], dateRattachement: "2026-03-31" });
    expect(modifie.note).toMatch(/compte choisi à la main/);
    expect(avecCategorie(choixParDefaut(p), "repas")).toMatchObject({ compte: "6257", categorie: "repas" });
    expect(avecCompte(choixParDefaut(p), "651").categorie).toBe("abonnement_logiciel");
    expect(avecCompte(choixParDefaut(p), "6064").categorie).toBeNull();
  });
  it("refuse un compte de banque ou d'attente, une date invalide ou future", () => {
    const p = prop(base(), "l4"), c = choixParDefaut(p);
    expect(erreurChoix(p, c, "2026-12-21")).toBeNull();
    for (const compte of ["5121", "4711", "", "65"]) expect(erreurChoix(p, { ...c, compte }, "2026-12-21")).toMatch(/compte/);
    expect(erreurChoix(p, { ...c, date: "" }, "2026-12-21")).toMatch(/Date/);
    expect(erreurChoix(p, { ...c, date: "2027-01-05" }, "2026-12-21")).toMatch(/futur/);
  });
  it("facture confirmée : la sortie solde la dette (401), la charge n'est comptée qu'une fois", () => {
    const s = avecFactureFournisseur(), p = prop(s, "p4");
    const d = demandeClassement(p, avecFacture(choixParDefaut(p), p.factures[0]), "op-3");
    expect(d.lignes).toEqual([{ compte: "401", montant: "800.00" }]);
    expect(d.note).toBe("Rattachement direct — règle la facture fournisseur Dupontel Conseil D-12");
    const charges = (x: SourcesEtats) => calculerEtats(construireJournal(x), X).resultat.sections.find(k => k.cle === "charges_exploitation")!.total.montant;
    const avant = charges(s);
    const apres = charges({ ...s, classements: [{ id: "c", transaction_id: "p4", lignes: d.lignes, date_rattachement: null, note: d.note, cree_le: "2026-12-21T10:00:00Z", annule_le: null }] });
    expect(avant - apres).toBe(80000); // la sortie n'est plus une seconde charge
    expect(calculerEtats(construireJournal({ ...s, classements: [{ id: "c", transaction_id: "p4", lignes: d.lignes, date_rattachement: null, note: d.note, cree_le: "2026-12-21T10:00:00Z", annule_le: null }] }), X).bilan.ecart).toBe(0);
  });
  it("après validation : la charge est certaine, sort des propositions, garde « sans justificatif » ; annulée, elle revient à sa proposition", () => {
    const s = base(), p = prop(s, "l4"), d = demandeClassement(p, choixParDefaut(p), "op");
    const classe = { id: "c", transaction_id: "l4", lignes: d.lignes, date_rattachement: d.dateRattachement, note: d.note, cree_le: "2026-12-21T10:00:00Z", annule_le: null as string | null };
    const j = construireJournal({ ...s, classements: [classe] });
    const e = j.ecritures.find(x => x.id === "banque:l4")! as Ecriture;
    expect(e).toMatchObject({ confiance: "certaine", statut: "Classée par un administrateur — sans justificatif rattaché", ht: null, tva: null });
    expect(e.analogie ?? null).toBeNull();
    expect(j.constats.find(c => c.cle === "classements_deduits")).toMatchObject({ nb: 3 });
    const total = (x: SourcesEtats) => calculerEtats(construireJournal(x), X).resultat.resultatNet.montant;
    expect(total({ ...s, classements: [classe] })).toBe(total(s)); // même compte : le résultat ne bouge pas
    const annule = construireJournal({ ...s, classements: [{ ...classe, annule_le: "2026-12-21T11:00:00Z" }] });
    expect(annule.constats.find(c => c.cle === "classements_deduits")).toMatchObject({ nb: 4 });
  });
});

const classer = vi.fn(), annuler = vi.fn(), relireClassement = vi.fn().mockResolvedValue(null);
vi.mock("@/lib/comptabilite/etats/lecture", () => ({ classerOperation: (...a: unknown[]) => classer(...a), annulerClassement: (...a: unknown[]) => annuler(...a), lireClassementActif: (...a: unknown[]) => relireClassement(...a) }));
vi.mock("xlsx", () => ({ utils: { json_to_sheet: (l: unknown[]) => l, book_new: () => ({}), book_append_sheet: vi.fn() }, writeFile: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
import PanneauEcritures from "@/components/comptabilite/etats/PanneauEcritures";

describe("Rattachement direct — fenêtre « Charges classées par analogie »", () => {
  const onChange = vi.fn();
  const ouvrir = (s = avecFactureFournisseur()) => {
    const j = construireJournal(s), ids = j.constats.find(c => c.cle === "classements_deduits")!.ecritureIds!;
    const mouvements = j.ecritures.filter(e => ids.includes(e.id)).map(e => { const l = e.lignes.find(x => !x.compte.startsWith("512"))!; return { ecriture: e, compte: l.compte, debit: l.debit, credit: l.credit, retenu: l.debit }; });
    render(<PanneauEcritures ouverture={{ titre: "Charges classées par analogie avec vos décisions passées", chiffre: { montant: mouvements.reduce((x, m) => x + m.retenu, 0), mouvements, vide: "" } }} onFermer={() => undefined}
      actions={{ sources: s, ecritures: j.ecritures, onChange }} />);
    const ligne = (texte: string) => screen.getAllByTestId("panneau-ligne").find(l => l.textContent!.includes(texte))!;
    return { ligne };
  };
  beforeEach(() => { classer.mockReset().mockResolvedValue("classement-1"); annuler.mockReset().mockResolvedValue(true); relireClassement.mockReset().mockResolvedValue(null); onChange.mockReset(); vi.spyOn(window, "confirm").mockReturnValue(true); });

  it("retire une ligne après un refus déjà classée uniquement si la relecture confirme une décision active", async () => {
    classer.mockRejectedValueOnce(new Error("Cette opération est déjà classée"));
    relireClassement.mockResolvedValueOnce({ id: "decision-confirmee", transaction_id: "l4", lignes: [{ compte: "651", montant: "25.00" }], date_rattachement: null, annule_le: null });
    const { ligne } = ouvrir();
    fireEvent.click(within(ligne("LOGICIEL")).getByTestId("valider-rattachement"));
    await waitFor(() => expect(screen.getAllByTestId("panneau-ligne")).toHaveLength(3));
    expect(relireClassement).toHaveBeenCalledWith(["l4"]);
    fireEvent.click(screen.getByRole("button", { name: /Les afficher/ }));
    expect(within(ligne("LOGICIEL")).getByTestId("rattachement-fait")).toHaveTextContent("Classé en 651");
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("retire les décisions serveur déjà confirmées même si le détail ouvert conserve ses anciennes écritures", () => {
    const s = avecFactureFournisseur(), j = construireJournal(s);
    const ids = j.constats.find(c => c.cle === "classements_deduits")!.ecritureIds!;
    const mouvements = j.ecritures.filter(e => ids.includes(e.id)).map(e => { const l = e.lignes.find(x => !x.compte.startsWith("512"))!; return { ecriture: e, compte: l.compte, debit: l.debit, credit: l.credit, retenu: l.debit }; });
    render(<PanneauEcritures ouverture={{ titre: "Détail ancien", chiffre: { montant: 114350, mouvements, vide: "" } }} onFermer={() => undefined} actions={{ sources: { ...s, classements: [{ id: "decision-serveur", transaction_id: "l4", lignes: [{ compte: "651", montant: "25.00" }], date_rattachement: null, note: null, cree_le: null, annule_le: null }] }, ecritures: j.ecritures, onChange }} />);
    expect(screen.getAllByTestId("panneau-ligne")).toHaveLength(3);
    expect(screen.getByTestId("panneau-classees")).toHaveTextContent("1 opération classée retirée");
    expect(classer).not.toHaveBeenCalled();
  });

  it("colonne Actions sur chaque ligne : compte, catégorie et date proposés affichés, rien n'est enregistré à l'ouverture", () => {
    const { ligne } = ouvrir();
    expect(screen.getByRole("columnheader", { name: "Actions" })).toBeInTheDocument();
    expect(screen.getAllByTestId("panneau-actions")).toHaveLength(4);
    // Le montant reste lisible dans la colonne fixe, même quand elle recouvre les colonnes de montants.
    for (const m of screen.getAllByTestId("panneau-actions-montant")) expect(m.textContent).toMatch(/\d.*€/);
    expect(screen.getAllByTestId("panneau-actions-montant")).toHaveLength(4);
    const l = within(ligne("LOGICIEL"));
    expect(l.getByTestId("rattachement-compte").textContent).toBe("651 — Redevances pour licences et logiciels");
    expect(l.getByTestId("rattachement-categorie").textContent).toContain("Abonnement logiciel");
    expect(l.getByTestId("rattachement-date").textContent).toBe("Rattaché au 05/04/2026 (date du paiement)");
    expect(within(ligne("TRAITEUR")).getByTestId("rattachement-compte").textContent).toMatch(/^6257/);
    expect(classer).not.toHaveBeenCalled();
  });

  it("« Valider le rattachement » : un clic, un seul enregistrement même en double clic, ligne retirée de la liste, réaffichable et annulable, chiffres rafraîchis", async () => {
    const { ligne } = ouvrir();
    const bouton = within(ligne("LOGICIEL")).getByTestId("valider-rattachement");
    fireEvent.click(bouton); fireEvent.click(bouton);
    const avant = screen.getAllByTestId("panneau-ligne").length;
    await waitFor(() => expect(screen.getAllByTestId("panneau-ligne")).toHaveLength(avant - 1));
    expect(screen.queryByTestId("rattachement-fait")).toBeNull();
    expect(screen.getByTestId("panneau-classees").textContent).toMatch(/1 opération classée retirée de la liste/);
    fireEvent.click(within(screen.getByTestId("panneau-classees")).getByRole("button", { name: /Les afficher/ }));
    expect(screen.getAllByTestId("panneau-ligne")).toHaveLength(avant);
    expect(classer).toHaveBeenCalledTimes(1);
    expect(classer.mock.calls[0][0]).toMatchObject({ transactionId: "l4", lignes: [{ compte: "651", montant: "25.00" }], dateRattachement: null, regleCle: null });
    expect(within(ligne("LOGICIEL")).getByTestId("rattachement-fait").textContent).toMatch(/Classé en 651.*rattaché au 05\/04\/2026.*Justificatif toujours manquant.*HT et TVA non renseignés/);
    expect(onChange).toHaveBeenCalledTimes(1);
    fireEvent.click(within(ligne("LOGICIEL")).getByRole("button", { name: /Annuler/ }));
    await waitFor(() => expect(annuler).toHaveBeenCalledWith("classement-1"));
    await waitFor(() => expect(within(ligne("LOGICIEL")).getByTestId("valider-rattachement")).toBeInTheDocument());
  });

  it("échec puis nouvel essai : même identifiant de décision (pas de doublon), motif affiché sur la ligne", async () => {
    classer.mockRejectedValueOnce(new Error("délai dépassé"));
    const { ligne } = ouvrir();
    fireEvent.click(within(ligne("TRAITEUR")).getByTestId("valider-rattachement"));
    await waitFor(() => expect(within(ligne("TRAITEUR")).getByRole("alert").textContent).toBe("délai dépassé"));
    fireEvent.click(within(ligne("TRAITEUR")).getByTestId("valider-rattachement"));
    await waitFor(() => expect(classer).toHaveBeenCalledTimes(2));
    expect(classer.mock.calls[1][0].operationId).toBe(classer.mock.calls[0][0].operationId);
  });

  it("modification de la date avant validation : la date choisie est enregistrée et affichée", async () => {
    const { ligne } = ouvrir();
    fireEvent.click(within(ligne("TRAITEUR")).getByRole("button", { name: /Modifier/ }));
    fireEvent.change(within(ligne("TRAITEUR")).getByLabelText("Date de rattachement"), { target: { value: "2026-03-31" } });
    expect(within(ligne("TRAITEUR")).getByTestId("rattachement-date").textContent).toBe("Rattaché au 31/03/2026 (payé le 07/04/2026)");
    fireEvent.click(within(ligne("TRAITEUR")).getByTestId("valider-rattachement"));
    await waitFor(() => expect(classer).toHaveBeenCalledTimes(1));
    expect(classer.mock.calls[0][0]).toMatchObject({ transactionId: "r4", dateRattachement: "2026-03-31", lignes: [{ compte: "6257", montant: "18.50" }] });
  });

  it("proposition ambiguë : options affichées, validation impossible sans choix ; facture confirmée = dette soldée (401)", async () => {
    const { ligne } = ouvrir();
    const l = () => within(ligne("DUPONTEL"));
    expect(l().getByTestId("valider-rattachement")).toBeDisabled();
    expect(l().getByRole("checkbox")).toBeDisabled();
    expect(within(ligne("COTISATION")).getByTestId("valider-rattachement")).toBeDisabled();
    fireEvent.click(l().getByRole("button", { name: /Règle la facture Dupontel Conseil D-12/ }));
    expect(l().getByTestId("rattachement-compte").textContent).toMatch(/^401/);
    fireEvent.click(l().getByTestId("valider-rattachement"));
    await waitFor(() => expect(classer).toHaveBeenCalledTimes(1));
    expect(classer.mock.calls[0][0]).toMatchObject({ transactionId: "p4", lignes: [{ compte: "401", montant: "800.00" }] });
  });

  it("validation en lot : seules les propositions sans ambiguïté, récapitulatif explicite, rien avant la confirmation", async () => {
    const { ligne } = ouvrir();
    fireEvent.click(screen.getByRole("button", { name: /Sélectionner les 2 proposition/ }));
    expect(within(ligne("DUPONTEL")).getByRole("checkbox")).not.toBeChecked();
    fireEvent.click(screen.getByTestId("valider-selection"));
    const recap = await screen.findByTestId("recap-rattachement");
    expect(within(recap).getAllByTestId("recap-ligne")).toHaveLength(2);
    expect(recap.textContent).toMatch(/Valider 2 rattachement\(s\) — 43,50/);
    expect(recap.textContent).toContain("651 — Redevances pour licences et logiciels");
    expect(recap.textContent).toContain("6257 — Réceptions (repas)");
    expect(classer).not.toHaveBeenCalled();
    fireEvent.click(within(recap).getByTestId("confirmer-selection"));
    await waitFor(() => expect(classer).toHaveBeenCalledTimes(2));
    expect(classer.mock.calls.map(c => c[0].transactionId).sort()).toEqual(["l4", "r4"]);
    await waitFor(() => expect(screen.getByTestId("panneau-classees").textContent).toMatch(/2 opérations classées retirées de la liste/));
    expect(screen.queryByTestId("rattachement-fait")).toBeNull();
    fireEvent.click(within(screen.getByTestId("panneau-classees")).getByRole("button", { name: /Les afficher/ }));
    expect(screen.getAllByTestId("rattachement-fait")).toHaveLength(2);
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

describe("Rattachement direct — fenêtre « Sorties bancaires non classées »", () => {
  const ouvrir = () => {
    const s = base({ transactions: [t("a1", "2026-01-02", -32766.3, "VIREMENT SEPA EMIS MOTIF PRESTATIONS BEN FICTIF ACADEMY"), t("a3", "2026-01-04", -900, "PRLV LOYER FICTIF")] });
    const j = construireJournal(s);
    const mouvements = j.ecritures.filter(e => e.lignes.some(l => l.compte === "4711")).map(e => { const l = e.lignes.find(x => x.compte === "4711")!; return { ecriture: e, compte: l.compte, debit: l.debit, credit: l.credit, retenu: l.debit }; });
    render(<PanneauEcritures ouverture={{ titre: "Sorties bancaires non classées", chiffre: { montant: mouvements.reduce((x, m) => x + m.retenu, 0), mouvements, vide: "" } }} onFermer={() => undefined} actions={{ sources: s, ecritures: j.ecritures, onChange: vi.fn() }} />);
    return (texte: string) => within(screen.getAllByTestId("panneau-ligne").find(l => l.textContent!.includes(texte))!);
  };
  beforeEach(() => { classer.mockReset().mockResolvedValue("classement-1"); });

  it("une opération en attente se classe depuis sa ligne : choix du compte obligatoire s'il y en a plusieurs, un clic s'il n'y en a qu'un", async () => {
    const ligne = ouvrir();
    expect(screen.getAllByTestId("panneau-actions")).toHaveLength(2);
    expect(ligne("ACADEMY").getByTestId("rattachement-compte").textContent).toBe("Compte à choisir ci-dessous");
    expect(ligne("ACADEMY").getByTestId("valider-rattachement")).toBeDisabled();
    fireEvent.click(ligne("ACADEMY").getByRole("button", { name: /Classer en 611/ }));
    fireEvent.click(ligne("ACADEMY").getByTestId("valider-rattachement"));
    await waitFor(() => expect(classer).toHaveBeenCalledTimes(1));
    expect(classer.mock.calls[0][0]).toMatchObject({ transactionId: "a1", lignes: [{ compte: "611", montant: "32766.30" }], dateRattachement: null });
    expect(ligne("LOYER").getByTestId("rattachement-compte").textContent).toMatch(/^6132/);
    fireEvent.click(ligne("LOYER").getByTestId("valider-rattachement"));
    await waitFor(() => expect(classer).toHaveBeenCalledTimes(2));
    expect(classer.mock.calls[1][0]).toMatchObject({ transactionId: "a3", lignes: [{ compte: "6132", montant: "900.00" }] });
  });
});


describe("Rattachement direct — mêmes mots dans le libellé : même classement proposé aux autres lignes", () => {
  const A = "PRELEVEMENT - PRLV SEPA FORM.DEV ECH/050126 ID EMETTEUR/FR37ZZZ82CCB1 MDT/2023022400707 REF/ FORM.DEV";
  const B = "PRELEVEMENT - PRLV SEPA FORM.DEV ECH/050226 ID EMETTEUR/FR37ZZZ82CCB1 MDT/2023022400707 REF/ FORM.DEV";
  const C = "PRELEVEMENT - PRLV SEPA FORM.DEV ECH/050326 ID EMETTEUR/FR37ZZZ82CCB1 MDT/2023022400707 REF/ FORM.DEV";
  const ouvrir = () => {
    const s = base({ transactions: [t("f1", "2026-01-05", -67.2, A), t("f2", "2026-02-05", -67.2, B), t("f3", "2026-03-05", -70, C), t("o1", "2026-01-04", -900, "PRLV LOYER FICTIF"), t("e1", "2026-01-06", 67.2, A)] });
    const j = construireJournal(s);
    const mouvements = j.ecritures.filter(e => e.lignes.some(l => l.compte === "4711")).map(e => { const l = e.lignes.find(x => x.compte === "4711")!; return { ecriture: e, compte: l.compte, debit: l.debit, credit: l.credit, retenu: l.debit }; });
    render(<PanneauEcritures ouverture={{ titre: "Sorties bancaires non classées", chiffre: { montant: mouvements.reduce((x, m) => x + m.retenu, 0), mouvements, vide: "" } }} onFermer={() => undefined} actions={{ sources: s, ecritures: j.ecritures, onChange: vi.fn() }} />);
    return { s, j, ligne: (texte: string) => within(screen.getAllByTestId("panneau-ligne").find(l => l.textContent!.includes(texte))!) };
  };
  let n = 0;
  beforeEach(() => { n = 0; classer.mockReset().mockImplementation(async () => `classement-${++n}`); });

  it("mots retenus : le tiers et l'objet, jamais les références chiffrées ni le vocabulaire de la banque", () => {
    expect(motsLibelle(A)).toEqual(["dev", "form"]);
    expect(motsLibelle(A)).toEqual(motsLibelle(B));
    expect(motsLibelle("VIR SEPA INST EMIS /MOTIF STAGE /BEN FANTA /REFDO B90E37C332C0420CB7E14B9")).toEqual(["fanta", "stage"]);
    expect(motsLibelle("VIREMENT SEPA 123")).toEqual([]);
  });

  it("semblables : mêmes mots et même sens seulement ; un libellé sans mot utile ne rapproche rien", () => {
    const { s, j } = ouvrir();
    const toutes = j.ecritures.map(e => propositionRattachement(e, s, j.ecritures)).filter(Boolean) as NonNullable<ReturnType<typeof propositionRattachement>>[];
    const source = toutes.find(p => p.transactionId === "f1")!;
    expect(lignesSemblables(source, toutes).map(p => p.transactionId).sort()).toEqual(["f2", "f3"]);
    expect(lignesSemblables({ ...source, libelle: "VIREMENT SEPA 123" }, toutes)).toEqual([]);
  });

  it("après validation : les autres lignes de mêmes mots sont proposées, rien n'est classé avant confirmation ; décochée = laissée ; chacune garde sa date", async () => {
    const s = base({ transactions: [t("y1", "2026-01-04", -900, "PRLV LOYER FICTIF ECH/0101 REF 111"), t("y2", "2026-02-04", -900, "PRLV LOYER FICTIF ECH/0102 REF 222"),
      t("y3", "2026-03-04", -950, "PRLV LOYER FICTIF ECH/0103 REF 333"), t("y4", "2026-04-04", -900, "PRLV LOYER FICTIF ECH/0104 REF 444"), t("z1", "2026-01-09", -40, "CB TRAITEUR FICTIF LYON")] });
    const j = construireJournal(s);
    const mouvements = j.ecritures.filter(e => e.lignes.some(l => l.compte === "4711")).map(e => { const l = e.lignes.find(x => x.compte === "4711")!; return { ecriture: e, compte: l.compte, debit: l.debit, credit: l.credit, retenu: l.debit }; });
    const onChange = vi.fn();
    render(<PanneauEcritures ouverture={{ titre: "Sorties bancaires non classées", chiffre: { montant: mouvements.reduce((x, m) => x + m.retenu, 0), mouvements, vide: "" } }} onFermer={() => undefined} actions={{ sources: s, ecritures: j.ecritures, onChange }} />);
    const ligne = (texte: string) => within(screen.getAllByTestId("panneau-ligne").find(l => l.textContent!.includes(texte))!);
    expect(ligne("REF 111").getByTestId("rattachement-compte").textContent).toMatch(/^6132/);
    fireEvent.click(ligne("REF 111").getByTestId("valider-rattachement"));
    const dialogue = await screen.findByTestId("semblables-rattachement");
    expect(classer).toHaveBeenCalledTimes(1);
    expect(dialogue.textContent).toContain("FICTIF LOYER");
    expect(dialogue.textContent).toContain("6132");
    expect(within(dialogue).getAllByTestId("semblable-ligne")).toHaveLength(3);
    expect(dialogue.textContent).not.toContain("TRAITEUR");
    fireEvent.click(within(dialogue).getByLabelText(/opération du 04\/04\/2026/));
    fireEvent.click(within(dialogue).getByTestId("confirmer-semblables"));
    await waitFor(() => expect(classer).toHaveBeenCalledTimes(3));
    expect(classer.mock.calls.slice(1).map(c => c[0])).toMatchObject([
      { transactionId: "y2", lignes: [{ compte: "6132", montant: "900.00" }], dateRattachement: null },
      { transactionId: "y3", lignes: [{ compte: "6132", montant: "950.00" }], dateRattachement: null },
    ]);
    await waitFor(() => expect(screen.queryByTestId("semblables-rattachement")).toBeNull());
    expect(screen.getByTestId("panneau-classees").textContent).toMatch(/3 opérations classées/);
    expect(screen.getAllByTestId("panneau-ligne")).toHaveLength(2); // y4 laissée, traiteur intact
  });

  it("« Non, seulement celle-ci » : aucune autre opération n'est classée", async () => {
    const s = base({ transactions: [t("y1", "2026-01-04", -900, "PRLV LOYER FICTIF REF 111"), t("y2", "2026-02-04", -900, "PRLV LOYER FICTIF REF 222")] });
    const j = construireJournal(s);
    const mouvements = j.ecritures.filter(e => e.lignes.some(l => l.compte === "4711")).map(e => { const l = e.lignes.find(x => x.compte === "4711")!; return { ecriture: e, compte: l.compte, debit: l.debit, credit: l.credit, retenu: l.debit }; });
    render(<PanneauEcritures ouverture={{ titre: "Sorties", chiffre: { montant: 180000, mouvements, vide: "" } }} onFermer={() => undefined} actions={{ sources: s, ecritures: j.ecritures, onChange: vi.fn() }} />);
    fireEvent.click(within(screen.getAllByTestId("panneau-ligne").find(l => l.textContent!.includes("REF 111"))!).getByTestId("valider-rattachement"));
    fireEvent.click(within(await screen.findByTestId("semblables-rattachement")).getByRole("button", { name: /Non, seulement celle-ci/ }));
    await waitFor(() => expect(screen.queryByTestId("semblables-rattachement")).toBeNull());
    expect(classer).toHaveBeenCalledTimes(1);
    expect(screen.getAllByTestId("panneau-ligne")).toHaveLength(1);
  });
});
