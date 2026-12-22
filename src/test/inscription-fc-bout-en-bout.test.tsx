/**
 * Inscription formation continue VTC et TAXI depuis le formulaire du CRM, de bout en bout.
 * Données fictives, base en mémoire, transport de mail simulé : aucun vrai élève n'est contacté.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { envoyerAvecCle, type DepotNotifications, type LigneNotification } from "../../supabase/functions/sync-outlook-emails/notification";

(globalThis as any).ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

const b = vi.hoisted(() => ({
  apprenants: [] as any[], sessions: [] as any[], liens: [] as any[], modeles: [] as any[],
  journal: new Map<string, any>(), envois: [] as { to: string; subject: string }[],
  insertions: 0, appelsMail: 0,
  /** ok | refus (échec confirmé du fournisseur) | coupure (mail parti, réponse perdue) */
  transport: "ok" as "ok" | "refus" | "coupure",
  /** ok | coupure_apres_commit (fiche enregistrée, réponse perdue, relecture impossible une fois) */
  insertion: "ok" as "ok" | "coupure_apres_commit",
  relectureCoupee: 0,
  toasts: [] as any[], sonner: [] as { type: string; texte: string; options?: any }[],
  autoAssign: (async () => ({ success: false })) as (...a: any[]) => Promise<any>,
}));

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: (t: any) => { b.toasts.push(t); } }) }));
vi.mock("sonner", () => {
  const f = (type: string) => (texte: string, options?: any) => { b.sonner.push({ type, texte, options }); };
  return { toast: { success: f("success"), error: f("error"), warning: f("warning"), info: f("info") } };
});
vi.mock("@/hooks/useAutoAssignSession", () => ({ autoAssignToSession: (...a: any[]) => b.autoAssign(...a) }));
vi.mock("@/lib/filterPastDates", async (orig) => ({ ...(await orig() as object), filterFutureDateStrings: (l: string[]) => l }));
vi.mock("@/components/ui/select", () => ({
  Select: ({ value, onValueChange, children }: any) => <select value={value ?? ""} onChange={e => onValueChange?.(e.target.value)}><option value="" />{children}</select>,
  SelectTrigger: () => null, SelectValue: () => null, SelectLabel: () => null, SelectSeparator: () => null,
  SelectContent: ({ children }: any) => <>{children}</>, SelectGroup: ({ children }: any) => <>{children}</>,
  SelectItem: ({ value, children }: any) => <option value={value}>{children}</option>,
}));

vi.mock("@/integrations/supabase/client", () => {
  const tables = () => ({ apprenants: b.apprenants, sessions: b.sessions, session_apprenants: b.liens, email_templates: b.modeles } as Record<string, any[]>);
  const from = (table: string) => {
    const filtres: [string, any][] = []; let ilike: [string, string] | null = null; let aInserer: any = null; let unique = false;
    const lire = () => {
      if (table === "apprenants" && filtres.some(([c]) => c === "id") && b.relectureCoupee > 0) { b.relectureCoupee--; return { data: null, error: { message: "Failed to fetch" } }; }
      let l = (tables()[table] ?? []).filter(r => filtres.every(([c, v]) => r[c] === v));
      if (ilike) { const m = ilike[1].replace(/%/g, "").toLowerCase(); l = l.filter(r => String(r[ilike![0]] ?? "").toLowerCase().includes(m)); }
      return { data: unique ? (l[0] ?? null) : l, error: null };
    };
    const inserer = () => {
      const t = tables()[table];
      if (table === "apprenants") {
        b.insertions++;
        if (t.some(r => r.id === aInserer.id)) return { data: null, error: { code: "23505", message: "duplicate key value violates unique constraint \"apprenants_pkey\"" } };
        if (t.some(r => r.nom === aInserer.nom && r.prenom === aInserer.prenom)) return { data: null, error: { code: "23505", message: "duplicate key value violates unique constraint \"apprenants_nom_prenom_unique\"" } };
        t.push({ ...aInserer });
        if (b.insertion === "coupure_apres_commit") { b.insertion = "ok"; return { data: null, error: { message: "Failed to fetch" } }; }
        return { data: { ...aInserer }, error: null };
      }
      if (table === "session_apprenants" && t.some(r => r.session_id === aInserer.session_id && r.apprenant_id === aInserer.apprenant_id)) return { data: null, error: { code: "23505", message: "doublon" } };
      t.push({ ...aInserer }); return { data: { ...aInserer }, error: null };
    };
    const q: any = {
      select: () => q, order: () => q, limit: () => q,
      eq: (c: string, v: any) => { filtres.push([c, v]); return q; },
      ilike: (c: string, v: string) => { ilike = [c, v]; return q; },
      insert: (p: any) => { aInserer = p; return q; },
      single: () => { unique = true; return q; }, maybeSingle: () => { unique = true; return q; },
      then: (ok: any, ko: any) => Promise.resolve(aInserer ? inserer() : lire()).then(ok, ko),
    };
    return q;
  };
  /** Serveur simulé : même cœur que la fonction réelle, journal en mémoire, transport factice. */
  const depot: DepotNotifications = {
    reserver: (l) => { if (b.journal.has(l.cle)) return Promise.resolve(null); const iso = new Date().toISOString(); const n = { ...l, statut: "en_cours", tentatives: 1, erreur: null, cree_le: iso, maj_le: iso } as LigneNotification; b.journal.set(l.cle, n); return Promise.resolve({ ...n }); },
    lire: (c) => Promise.resolve(b.journal.has(c) ? { ...b.journal.get(c) } : null),
    basculer: (c, a, v) => { const l = b.journal.get(c); if (l.statut !== a.statut || l.tentatives !== a.tentatives) return Promise.resolve(false); b.journal.set(c, { ...l, ...v }); return Promise.resolve(true); },
    traceEnvoi: (dest, sujet) => Promise.resolve(b.envois.some(e => e.to === dest && e.subject === sujet) ? "envoye" : "aucune"),
  };
  const invoke = async (_nom: string, { body }: any) => {
    b.appelsMail++;
    const mode = b.transport;
    const r = await envoyerAvecCle({ cle: body.cleNotification, apprenantId: body.apprenantId, destinataire: body.to, sujet: body.subject, reprise: body.reprise }, depot, async () => {
      if (mode === "refus") throw new Error("Échec envoi email (422): refusé");
      b.envois.push({ to: body.to, subject: body.subject });
      if (mode === "coupure") throw new Error("fetch failed: timeout");
      return "accuse";
    });
    if (mode === "coupure") return { data: null, error: { message: "Failed to send a request to the Edge Function" } };
    const ok = r.statut === "envoye" || r.statut === "deja_envoye";
    return { data: { success: ok, skipped: r.statut === "deja_envoye", statut: r.statut, error: ok ? null : (r as any).erreur }, error: null };
  };
  return { supabase: { from, functions: { invoke } } };
});

import { ApprenantForm } from "@/components/apprenants/ApprenantForm";
import { inscrireDansSessionFC } from "@/lib/inscriptionSessionFC";
import { envoyerMailInscription, mailBienvenue } from "@/lib/inscriptionApprenant";

const DATES = "23 et 24 décembre 2026";
const session = (id: string, filiere: string, dates = DATES) => ({ id, nom: `Formation Continue ${filiere.toUpperCase()} - ${dates}`, date_debut: "2026-12-23", date_fin: "2026-12-24" });
const selectAvec = (valeur: string) => Array.from(document.querySelectorAll("select")).find(s => Array.from(s.options).some(o => o.value === valeur))!;
const ouvrir = async (filiere: "vtc" | "taxi" | null, nom = "FICTIF", choisirDates = true, inscrit = true) => {
  render(<QueryClientProvider client={new QueryClient()}><ApprenantForm /></QueryClientProvider>);
  fireEvent.click(screen.getByRole("button", { name: /Ajouter un apprenant/ }));
  fireEvent.change(await screen.findByLabelText("Nom *"), { target: { value: nom } });
  fireEvent.change(screen.getByLabelText("Prénom *"), { target: { value: "Essai" } });
  fireEvent.change(document.querySelector("#email")!, { target: { value: "essai@exemple.invalid" } });
  if (filiere) {
    // Une inscription effective : un prospect ne prend jamais de place en session.
    if (inscrit) fireEvent.click(screen.getByLabelText(/Client/));
    fireEvent.change(selectAvec("continue-vtc"), { target: { value: `continue-${filiere}` } });
    const etiquette = await screen.findByText("Dates de formation continue");
    if (choisirDates) fireEvent.change(etiquette.parentElement!.querySelector("select")!, { target: { value: DATES } });
  }
};
const champDatesFC = () => screen.getByText("Dates de formation continue").parentElement!.querySelector("select")! as HTMLSelectElement;
const valider = () => fireEvent.submit(document.querySelector("form")!);
const titres = () => b.toasts.map(t => t.title);
const ferme = () => waitFor(() => expect(document.querySelector("form")).toBeNull());

beforeEach(() => {
  b.apprenants = []; b.liens = []; b.journal = new Map(); b.envois = []; b.toasts = []; b.sonner = [];
  b.sessions = [session("s-vtc", "vtc"), session("s-taxi", "taxi"), session("s-nov-vtc", "vtc", "17 et 18 novembre 2026"), session("s-nov-taxi", "taxi", "17 et 18 novembre 2026")];
  b.modeles = [{ id: "pre-information-vtc-sans-date", subject_template: "Pré-information {{prenom}}", body_template: "<p>{{nom}}</p>" }];
  b.insertions = 0; b.appelsMail = 0; b.transport = "ok"; b.insertion = "ok"; b.relectureCoupee = 0;
  b.autoAssign = async () => ({ success: false });
});

describe.each(["vtc", "taxi"] as const)("Inscription formation continue %s depuis le CRM", (filiere) => {
  it("succès : fiche créée, ajoutée à la bonne session, un seul mail de bienvenue, formulaire fermé, aucune erreur", async () => {
    await ouvrir(filiere); valider(); await ferme();
    expect(b.apprenants).toHaveLength(1);
    expect(b.apprenants[0]).toMatchObject({ formation_choisie: `continue-${filiere}`, date_examen_pratique: DATES });
    expect(b.liens).toEqual([expect.objectContaining({ session_id: `s-${filiere}`, apprenant_id: b.apprenants[0].id })]);
    expect(b.envois.map(e => e.subject)).toEqual(["Bienvenue chez Ftransport - Essai FICTIF"]);
    expect(titres()).toEqual(["Apprenant ajouté"]);
    expect(b.toasts[0].description).toContain("Mails envoyés : Bienvenue");
    expect(b.toasts[0].description).toContain(`Ajouté à la session « Formation Continue ${filiere.toUpperCase()} - ${DATES} »`);
    expect(b.sonner).toEqual([]);
  });

  it("échec du mail : l'inscription reste un succès, statut du mail explicite, reprise ciblée = un seul mail", async () => {
    b.transport = "refus";
    await ouvrir(filiere); valider(); await ferme();
    expect(titres()).toEqual(["Apprenant ajouté"]);
    expect(b.toasts[0].description).toContain("Mail Bienvenue NON envoyé (échec confirmé");
    expect(b.apprenants).toHaveLength(1); expect(b.liens).toHaveLength(1); expect(b.envois).toHaveLength(0);
    const alerte = b.sonner.find(s => s.type === "error")!;
    expect(alerte.texte).toContain("Inscription enregistrée, mais le mail de bienvenue n'est pas parti");
    b.transport = "ok";
    await act(async () => { await alerte.options.action.onClick(); });
    expect(b.envois).toHaveLength(1);
    expect(b.sonner.at(-1)).toMatchObject({ type: "success", texte: "Mail de bienvenue envoyé." });
    await act(async () => { await alerte.options.action.onClick(); });
    expect(b.envois).toHaveLength(1);
    expect(b.sonner.at(-1)!.texte).toContain("déjà parti");
  });

  it("vrai doublon (autre fiche au même nom) : refus, formulaire ouvert, ni session ni mail", async () => {
    b.apprenants.push({ id: "ancienne", nom: "FICTIF", prenom: "Essai" });
    await ouvrir(filiere); valider();
    await waitFor(() => expect(titres()).toEqual(["Doublon détecté"]));
    expect(document.querySelector("form")).not.toBeNull();
    expect(b.apprenants).toHaveLength(1); expect(b.liens).toEqual([]); expect(b.appelsMail).toBe(0);
  });

  it("double clic simultané : une seule fiche, une seule inscription en session, un seul mail", async () => {
    await ouvrir(filiere); valider(); valider(); valider(); await ferme();
    expect(b.insertions).toBe(1); expect(b.apprenants).toHaveLength(1); expect(b.liens).toHaveLength(1); expect(b.envois).toHaveLength(1);
  });

  it("coupure réseau après enregistrement : la nouvelle validation retrouve la fiche, sans doublon ni second mail", async () => {
    b.insertion = "coupure_apres_commit"; b.relectureCoupee = 1;
    await ouvrir(filiere); valider();
    await waitFor(() => expect(titres()).toEqual(["Enregistrement à confirmer"]));
    expect(document.querySelector("form")).not.toBeNull();
    expect(b.apprenants).toHaveLength(1); expect(b.appelsMail).toBe(0);
    valider(); await ferme();
    expect(titres()).toEqual(["Enregistrement à confirmer", "Apprenant déjà enregistré"]);
    expect(b.apprenants).toHaveLength(1); expect(b.liens).toHaveLength(1); expect(b.envois).toHaveLength(1);
  });

  it("coupure réseau après enregistrement, relecture possible : succès direct", async () => {
    b.insertion = "coupure_apres_commit";
    await ouvrir(filiere); valider(); await ferme();
    expect(titres()).toEqual(["Apprenant déjà enregistré"]);
    expect(b.apprenants).toHaveLength(1); expect(b.liens).toHaveLength(1); expect(b.envois).toHaveLength(1);
  });

  it("mail parti mais réponse perdue : statut « inconnu », la reprise vérifie le journal et ne renvoie rien", async () => {
    b.transport = "coupure";
    await ouvrir(filiere); valider(); await ferme();
    expect(titres()).toEqual(["Apprenant ajouté"]);
    expect(b.toasts[0].description).toContain("résultat inconnu");
    expect(b.envois).toHaveLength(1);
    b.transport = "ok";
    const alerte = b.sonner.find(s => s.type === "error")!;
    const confirmer = vi.spyOn(window, "confirm").mockReturnValue(true);
    await act(async () => { await alerte.options.action.onClick(); });
    expect(b.envois).toHaveLength(1);
    expect(confirmer).not.toHaveBeenCalled();
    expect(b.sonner.at(-1)!.texte).toContain("déjà parti");
    confirmer.mockRestore();
  });

  it("session introuvable ou affectation en panne : l'inscription reste un succès, l'anomalie est signalée à part", async () => {
    b.sessions = []; b.autoAssign = async () => { throw new Error("panne fictive"); };
    await ouvrir(filiere);
    fireEvent.click(screen.getByLabelText(/Client/));
    valider(); await ferme();
    expect(titres()).toEqual(["Apprenant ajouté"]);
    expect(b.apprenants).toHaveLength(1); expect(b.envois).toHaveLength(1);
    const avertissements = b.sonner.filter(s => s.type === "warning").map(s => s.texte);
    expect(avertissements.some(t => t.includes("panne fictive"))).toBe(true);
    expect(avertissements.some(t => t.includes("Aucune session"))).toBe(true);
  });

  it("22/12 : sans toucher au champ des dates, la date préremplie est visible, enregistrée et l'apprenant est dans la session", async () => {
    await ouvrir(filiere, "FICTIF", false);
    expect(champDatesFC().value).toBe("26 et 27 mai 2026");
    expect(screen.getByText(/sera ajouté à la session de formation continue du 26 et 27 mai 2026/)).toBeTruthy();
    b.sessions.push({ id: `s-mai-${filiere}`, nom: `Formation Continue ${filiere.toUpperCase()} - 26 et 27 mai 2026`, date_debut: "2026-05-26", date_fin: "2026-05-27" });
    valider(); await ferme();
    expect(b.apprenants[0]).toMatchObject({ date_examen_pratique: "26 et 27 mai 2026", date_formation_catalogue: "26 et 27 mai 2026", statut: "inscrit" });
    expect(b.liens).toEqual([expect.objectContaining({ session_id: `s-mai-${filiere}` })]);
  });

  it("« Pas de date choisie encore » : fiche créée, aucune session, avertissement explicite, aucun échec silencieux", async () => {
    await ouvrir(filiere, "FICTIF", false);
    fireEvent.change(champDatesFC(), { target: { value: "pas_encore_choisi" } });
    expect(screen.getByText(/ne sera rattaché à aucune session/)).toBeTruthy();
    valider(); await ferme();
    expect(titres()).toEqual(["Apprenant ajouté"]);
    expect(b.apprenants).toHaveLength(1); expect(b.liens).toEqual([]);
    expect(b.sonner.some(s => s.type === "warning" && s.texte.includes("rattaché à aucune session"))).toBe(true);
  });

  it("prospect (devis non accepté) : fiche visible, aucune place prise, message explicite", async () => {
    await ouvrir(filiere, "FICTIF", true, false);
    valider(); await ferme();
    expect(b.apprenants[0]).toMatchObject({ statut: "prospect" });
    expect(b.liens).toEqual([]);
    expect(b.sonner.some(s => s.texte.includes("aucune place n'est prise"))).toBe(true);
  });

  it("réinscription légitime à une autre session : ajoutée, l'ancienne conservée, aucun second mail de bienvenue", async () => {
    await ouvrir(filiere); valider(); await ferme();
    const fiche = b.apprenants[0];
    const r = await inscrireDansSessionFC({ apprenantId: fiche.id, formation: `continue-${filiere}`, dates: "17 et 18 novembre 2026" });
    expect(r).toMatchObject({ etat: "inscrit", session: { id: `s-nov-${filiere}` } });
    expect(b.liens.map(l => l.session_id).sort()).toEqual([`s-${filiere}`, `s-nov-${filiere}`].sort());
    const m = await envoyerMailInscription({ nature: "bienvenue", fiche: { ...fiche, type_apprenant: filiere }, mail: mailBienvenue({ ...fiche, type_apprenant: filiere }) });
    expect(m.statut).toBe("deja_envoye");
    expect(b.envois).toHaveLength(1);
  });
});

describe("Non-régression des autres formations", () => {
  it("formation initiale VTC : pré-information puis bienvenue, aucune session de formation continue", async () => {
    await ouvrir(null); valider(); await ferme();
    expect(b.apprenants[0]).toMatchObject({ formation_choisie: "vtc-exam" });
    expect(b.envois.map(e => e.subject)).toEqual(["Pré-information Essai", "Bienvenue chez Ftransport - Essai FICTIF"]);
    expect(b.liens).toEqual([]);
    expect(titres()).toEqual(["Apprenant ajouté"]);
    expect(b.toasts[0].description).toContain("Mails envoyés : Pré-information + Bienvenue");
    expect(b.sonner).toEqual([]);
  });
});
