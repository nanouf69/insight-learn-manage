import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Serveur fictif en mémoire : aucune donnée réelle, aucun mail.
const base = vi.hoisted(() => ({ tables: {} as Record<string, any[]>, ecritures: [] as any[], appels: [] as any[], erreur: null as any }));
vi.mock("@/integrations/supabase/client", () => {
  const from = (table: string) => {
    let rows = () => (base.tables[table] ?? []).map(r => ({ ...r }));
    const filtres: ((r: any) => boolean)[] = [];
    let ecriture: any = null;
    const fin = () => {
      if (base.erreur) return { data: null, error: base.erreur };
      if (ecriture?.type === "update") { const cibles = (base.tables[table] ?? []).filter(r => filtres.every(f => f(r))); cibles.forEach(r => Object.assign(r, ecriture.valeurs)); base.ecritures.push({ table, ...ecriture }); return { data: cibles, error: null }; }
      if (ecriture?.type === "insert") { (base.tables[table] ??= []).push({ id: `n${base.ecritures.length}`, ...ecriture.valeurs }); base.ecritures.push({ table, ...ecriture }); return { data: [{ id: "n" }], error: null }; }
      let out = rows().filter(r => filtres.every(f => f(r)));
      if (table === "session_apprenants") out = out.map(l => ({ ...l, sessions: (base.tables.sessions ?? []).find(s => s.id === l.session_id) ?? null }));
      return { data: out, error: null };
    };
    const q: any = {
      select: () => q, order: () => q, limit: () => q, range: () => q, gte: () => q, ilike: () => q, or: () => q, not: (c: string) => { filtres.push(r => r[c] != null); return q; },
      is: (c: string, v: any) => { filtres.push(r => (r[c] ?? null) === v); return q; },
      eq: (c: string, v: any) => { filtres.push(r => r[c] === v); return q; },
      in: (c: string, v: any[]) => { filtres.push(r => v.includes(r[c])); return q; },
      update: (valeurs: any) => { ecriture = { type: "update", valeurs }; return q; },
      insert: (valeurs: any) => { ecriture = { type: "insert", valeurs }; return q; },
      maybeSingle: () => Promise.resolve({ ...fin(), data: fin().data?.[0] ?? null }),
      then: (ok: any, ko: any) => Promise.resolve(fin()).then(ok, ko),
    };
    return q;
  };
  return { supabase: { from, functions: { invoke: (nom: string, o: any) => { base.appels.push({ nom, ...o }); const a = (base.tables.apprenants ?? []).find(x => x.id === o.body.apprenant_id); if (a) a.auth_user_id = "compte-fictif"; (base.tables.emails ??= []).push({ id: "m1", apprenant_id: o.body.apprenant_id, type: "sent", subject: "Vos identifiants de connexion" }); return Promise.resolve({ data: { emailSent: true }, error: null }); } } } };
});
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
import { AlertesInscription } from "@/components/shared/AlertesInscription";
import { DEFAULT_MODULES_BY_TYPE } from "@/components/cours-en-ligne/modules-config";

const hier = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
const plusTard = new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10);
const session = { id: "s1", nom: "Session VTC et TAXI - fictive", date_debut: hier, date_fin: plusTard, types_apprenant: ["VTC", "TAXI"], creneaux: [], type_session: "theorique" };
const eleve = (p: any = {}) => ({ id: "e1", nom: "FICTIF", prenom: "Élève", email: "eleve@example.test", statut: "inscrit", type_apprenant: "vtc", formation_choisie: "vtc-exam", creneau_horaire: "journee",
  date_formation_catalogue: null, date_debut_formation: hier, date_fin_formation: plusTard, date_debut_cours_en_ligne: hier, date_fin_cours_en_ligne: plusTard,
  modules_autorises: DEFAULT_MODULES_BY_TYPE.vtc.filter(m => m !== 8), auth_user_id: null, dossier_principal_id: null, date_naissance: null, abandonnee: false, deleted_at: null, compte_cours_archive_at: null, ...p });
const afficher = (ids = ["e1"]) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AlertesInscription apprenantIds={ids} afficherNom /></QueryClientProvider>);

describe("Alerte rouge des inscriptions (écran, serveur fictif)", () => {
  beforeEach(() => {
    base.tables = { apprenants: [eleve()], sessions: [session], session_apprenants: [], emails: [], alertes_systeme: [{ type: "auto_credentials", created_at: new Date().toISOString(), details: JSON.stringify([{ id: "e1", success: false, error: "Erreur fictive de création" }]) }] };
    base.ecritures = []; base.appels = []; base.erreur = null;
    vi.spyOn(window, "confirm").mockReturnValue(true);
  });

  it("affiche chaque anomalie réelle avec sa cause constatée, puis les fait disparaître une à une après correction (sans doublon)", async () => {
    afficher();
    expect(await screen.findByText(/3 anomalies d'inscription à traiter/)).toBeInTheDocument();
    expect(screen.getByText(/échec « Erreur fictive de création »/)).toBeInTheDocument();
    expect(screen.getByText(/la session correspondante est « Session VTC et TAXI - fictive »/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Ajouter à cette session" }));
    await waitFor(() => expect(screen.getByText(/2 anomalies d'inscription à traiter/)).toBeInTheDocument());
    expect(base.ecritures).toEqual([expect.objectContaining({ table: "session_apprenants", type: "insert", valeurs: expect.objectContaining({ session_id: "s1", apprenant_id: "e1" }) })]);

    fireEvent.click(screen.getByRole("button", { name: "Ajouter les 1 module(s) manquant(s)" }));
    await waitFor(() => expect(screen.getByText(/1 anomalie d'inscription à traiter/)).toBeInTheDocument());
    // Ajout seul : tous les modules déjà attribués sont conservés.
    expect(base.tables.apprenants[0].modules_autorises).toEqual([...DEFAULT_MODULES_BY_TYPE.vtc].sort((a, b) => a - b));

    fireEvent.click(screen.getByRole("button", { name: "Créer le compte et envoyer les accès" }));
    await waitFor(() => expect(screen.queryByTestId("alertes-inscription")).not.toBeInTheDocument());
    expect(base.appels).toHaveLength(1);
    expect(base.appels[0].nom).toBe("create-apprenant-account");
  });

  it("relance sûre : si le compte a été créé entre-temps, aucun second compte n'est demandé", async () => {
    afficher();
    await screen.findByText(/anomalies d'inscription à traiter/);
    base.tables.apprenants[0].auth_user_id = "compte-deja-cree";
    fireEvent.click(screen.getByRole("button", { name: "Créer le compte et envoyer les accès" }));
    await waitFor(() => expect(base.appels).toHaveLength(1));
    expect(base.appels[0].nom).toBe("resend-credentials");
  });

  it("sans confirmation, rien n'est écrit ni envoyé ; sans anomalie, rien n'est affiché", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    const vue = afficher();
    await screen.findByText(/anomalies d'inscription à traiter/);
    for (const b of screen.getAllByRole("button")) fireEvent.click(b);
    expect(base.ecritures).toEqual([]);
    expect(base.appels).toEqual([]);
    vue.unmount();
    base.tables.apprenants = [eleve({ modules_autorises: [...DEFAULT_MODULES_BY_TYPE.vtc], auth_user_id: "u" })];
    base.tables.session_apprenants = [{ apprenant_id: "e1", session_id: "s1" }];
    base.tables.emails = [{ id: "m", apprenant_id: "e1", type: "sent" }];
    afficher();
    await waitFor(() => expect(screen.queryByTestId("alertes-inscription")).not.toBeInTheDocument());
  });

  it("doublon : « Fusionner avec… » ouvre la comparaison des deux fiches, sans rien écrire", async () => {
    base.tables.apprenants = [eleve({ prenom: "Haythem", telephone: "0600000001" }), eleve({ id: "e2", prenom: "hayhem", email: "autre@example.test", telephone: "+33 6 00 00 00 01" })];
    afficher();
    fireEvent.click(await screen.findByRole("button", { name: "Fusionner avec hayhem FICTIF" }));
    expect(await screen.findByRole("dialog", { name: /Fusionner les fiches — Haythem FICTIF/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Fusionner ces fiches" })).toBeDisabled();
    expect(base.ecritures).toEqual([]);
  });

  it("lecture impossible : l'erreur est affichée, jamais « aucune anomalie »", async () => {
    base.erreur = { message: "lecture fictive refusée" };
    afficher();
    expect(await screen.findByText(/Contrôle des inscriptions impossible/)).toBeInTheDocument();
    expect(screen.getByText(/lecture fictive refusée/)).toBeInTheDocument();
  });
});
