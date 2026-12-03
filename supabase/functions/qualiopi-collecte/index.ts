import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { canonique, estConvocation, estRelance, journeesEmargement, prochainStatutEchec, scriptsPrincipaux, sha256Hex, TYPES_DOC } from "./regles.ts";

// Collecte serveur des preuves Qualiopi : file d'événements + rapprochement quotidien.
// Appelants : la planification (clé serveur) ou un administrateur connecté.
// N'envoie aucun mail, ne modifie aucun statut d'indicateur, ne copie aucun original déjà stocké ailleurs.

const Body = z.object({
  declencheur: z.enum(["cron", "manuel"]).default("manuel"),
  regles: z.array(z.string().regex(/^[a-z_]{3,40}$/)).max(30).optional(),
});

type Candidat = {
  source_id: string;
  date: string;
  titre: string;
  description?: string;
  emplacement?: string;
  lien?: string | null;
  fichiers?: unknown[];
  materiel: unknown;
  fichierDistant?: { bucket: string; path: string };
  cur?: string;
};
type Lot = { candidats: Candidat[]; curseur?: string | null; ignores?: string[] };

const BUDGET_MS = 110_000;
const SITE = "https://ftransport.fr";
const PAGE = 1000;

function cheminPublic(url: string | null | undefined, bucket: string) {
  if (!url) return null;
  const i = url.indexOf(`/object/public/${bucket}/`);
  return i < 0 ? null : decodeURIComponent(url.slice(i + `/object/public/${bucket}/`.length).split("?")[0]);
}

async function noms(db: SupabaseClient, ids: string[]) {
  const m = new Map<string, string>();
  const u = [...new Set(ids.filter(Boolean))];
  for (let i = 0; i < u.length; i += 200) {
    const { data, error } = await db.from("apprenants").select("id, nom, prenom").in("id", u.slice(i, i + 200));
    if (error) throw error;
    for (const a of data ?? []) m.set(a.id, `${a.prenom ?? ""} ${a.nom ?? ""}`.trim());
  }
  return m;
}

async function lire(db: SupabaseClient, regle: string, depuis: string | null, ids: string[] | null, lot: number): Promise<Lot> {
  const sel = (t: string, cols: string, dateCol: string) => {
    let q = db.from(t).select(cols);
    if (ids) q = q.in("id", ids);
    else { if (depuis) q = q.gt(dateCol, depuis); q = q.order(dateCol, { ascending: true }).order("id", { ascending: true }).limit(lot); }
    return q;
  };
  const fin = (rows: any[], dateCol: string) => (ids ? null : rows.length ? rows[rows.length - 1][dateCol] : depuis);

  if (TYPES_DOC[regle]) {
    let q = sel("apprenant_documents_completes", "id, apprenant_id, type_document, titre, donnees, completed_at", "completed_at")
      .eq("type_document", TYPES_DOC[regle]).not("completed_at", "is", null);
    const { data, error } = await q; if (error) throw error;
    const n = await noms(db, (data ?? []).map((r: any) => r.apprenant_id));
    const lib: Record<string, string> = { analyse_besoin: "Analyse du besoin", positionnement: "Test de positionnement", evaluations: "Évaluation des acquis", satisfaction_reponses: "Questionnaire de satisfaction" };
    return {
      curseur: fin(data ?? [], "completed_at"),
      candidats: (data ?? []).map((r: any) => ({
        source_id: r.id, date: r.completed_at, cur: r.completed_at,
        titre: `${lib[regle]} remis — ${n.get(r.apprenant_id) || "apprenant " + String(r.apprenant_id).slice(0, 8)}`,
        description: "Formulaire validé par l'apprenant dans la plateforme. Contenu non recopié (minimisation) ; empreinte de version calculée sur la réponse enregistrée.",
        emplacement: "CRM > fiche apprenant > Formulaires",
        materiel: { completed_at: r.completed_at, donnees: r.donnees },
      })),
    };
  }
  if (regle === "convocations" || regle === "relances") {
    let q = sel("emails", "id, apprenant_id, subject, sent_at, created_at", "created_at").eq("type", "sent");
    q = regle === "convocations" ? q.ilike("subject", "%convocation%") : q.or("subject.ilike.%relance%,subject.ilike.%rappel%");
    const { data, error } = await q; if (error) throw error;
    const ok = (s: string) => (regle === "convocations" ? estConvocation(s) : estRelance(s));
    const garde = (data ?? []).filter((r: any) => ok(r.subject));
    const n = await noms(db, garde.map((r: any) => r.apprenant_id));
    return {
      curseur: fin(data ?? [], "created_at"),
      ignores: (data ?? []).filter((r: any) => !ok(r.subject)).map((r: any) => r.id),
      candidats: garde.map((r: any) => ({
        source_id: r.id, date: r.sent_at ?? r.created_at, cur: r.created_at,
        titre: `${regle === "convocations" ? "Convocation" : "Relance"} envoyée — ${r.subject}`.slice(0, 280),
        description: `Courriel envoyé enregistré dans le CRM${r.apprenant_id ? ` (dossier ${n.get(r.apprenant_id) || r.apprenant_id})` : ""}.`,
        emplacement: "CRM > fiche apprenant > E-mails",
        materiel: { subject: r.subject, sent_at: r.sent_at, apprenant_id: r.apprenant_id },
      })),
    };
  }
  if (regle === "emargements_jour") {
    const debut = depuis ? new Date(new Date(depuis).getTime() - 30 * 86400_000).toISOString().slice(0, 10) : "2000-01-01";
    const rows: { date_emargement: string }[] = [];
    for (let p = 0; ; p++) {
      const { data, error } = await db.from("emargements_fc").select("id, date_emargement")
        .not("signed_at", "is", null).eq("masque", false).eq("absent", false).gte("date_emargement", debut)
        .order("id").range(p * PAGE, p * PAGE + PAGE - 1);
      if (error) throw error;
      rows.push(...(data ?? []));
      if ((data ?? []).length < PAGE) break;
    }
    const auj = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
    let jours = journeesEmargement(rows, auj);
    if (ids) jours = jours.filter((j) => ids.includes(j.jour));
    return {
      curseur: jours.length ? `${jours[jours.length - 1].jour}T00:00:00Z` : depuis,
      candidats: jours.map((j) => ({
        source_id: j.jour, date: `${j.jour}T12:00:00Z`,
        titre: `Émargements signés du ${j.jour.split("-").reverse().join("/")} — ${j.n} signature(s)`,
        description: "Décompte des signatures réelles, non masquées et non absentes de la journée. Les signatures elles-mêmes restent dans le module émargement.",
        emplacement: "CRM > Sessions > émargements",
        materiel: { jour: j.jour, n: j.n },
      })),
    };
  }
  if (regle === "adaptations") {
    const { data, error } = await sel("qualiopi_adaptations", "id, stagiaire_reference, date_mise_en_place, mise_en_oeuvre_confirmee, created_at", "created_at").eq("mise_en_oeuvre_confirmee", true);
    if (error) throw error;
    return { curseur: fin(data ?? [], "created_at"), candidats: (data ?? []).map((r: any) => ({
      source_id: r.id, date: r.date_mise_en_place ? `${r.date_mise_en_place}T12:00:00Z` : r.created_at,
      titre: `Adaptation mise en œuvre — ${r.stagiaire_reference}`,
      description: "Adaptation confirmée comme réellement mise en œuvre. Le besoin (donnée sensible) n'est pas recopié ; consultation dans l'onglet Adaptations (accès administrateur).",
      emplacement: "CRM > Qualiopi > Indicateur 10 > Adaptations", materiel: r,
    })) };
  }
  if (regle === "formateurs_signatures") {
    const { data, error } = await sel("intervenant_signature_preuves", "id, document_id, pdf_path, pdf_empreinte, signed_at, created_at", "created_at");
    if (error) throw error;
    return { curseur: fin(data ?? [], "created_at"), candidats: (data ?? []).map((r: any) => ({
      source_id: r.id, date: r.signed_at ?? r.created_at,
      titre: `Engagement intervenant signé le ${String(r.signed_at ?? r.created_at).slice(0, 10)}`,
      description: `PDF signé conservé en place ; empreinte SHA-256 enregistrée à la signature : ${r.pdf_empreinte ?? "absente"}.`,
      emplacement: "CRM > Formateurs > signatures",
      fichiers: r.pdf_path ? [{ path: r.pdf_path, sha256: r.pdf_empreinte, type: "application/pdf", nom: r.pdf_path.split("/").pop(), provenance: "Original signé lu en place (non copié)" }] : [],
      materiel: { pdf_empreinte: r.pdf_empreinte, pdf_path: r.pdf_path },
    })) };
  }
  if (regle === "formateurs_documents" || regle === "soustraitance_factures" || regle === "soustraitance_contrats") {
    const t = regle === "formateurs_documents" ? "fournisseur_documents" : regle === "soustraitance_factures" ? "fournisseur_factures" : "contrats_fournisseurs";
    const cols = t === "fournisseur_documents" ? "id, titre, nom_fichier, url, type_document, created_at"
      : t === "fournisseur_factures" ? "id, nom_fichier, url, montant, numero_facture, date_facture, statut, date_paiement, created_at"
      : "id, titre, signed_at, signed_pdf_path, signed_pdf_url, created_at";
    let q = sel(t, cols, "created_at");
    if (t === "contrats_fournisseurs") q = q.not("signed_at", "is", null);
    const { data, error } = await q; if (error) throw error;
    return { curseur: fin(data ?? [], "created_at"), candidats: (data ?? []).map((r: any) => {
      const url = r.url ?? r.signed_pdf_url;
      const path = r.signed_pdf_path ?? cheminPublic(url, "fournisseur-documents");
      const titre = t === "fournisseur_factures"
        ? `Facture sous-traitant ${r.numero_facture ?? r.nom_fichier ?? ""} — ${r.montant ?? "?"} €${r.date_facture ? ` du ${r.date_facture}` : ""}`
        : t === "contrats_fournisseurs" ? `Contrat signé — ${r.titre ?? ""}` : `Document intervenant — ${r.titre ?? r.nom_fichier ?? ""}`;
      return {
        source_id: r.id, cur: r.created_at, date: r.signed_at ?? (r.date_facture ? `${r.date_facture}T12:00:00Z` : r.created_at), titre,
        description: t === "fournisseur_factures" ? `Statut enregistré : ${r.statut ?? "?"}${r.date_paiement ? `, payé le ${r.date_paiement}` : ""}. Une facture ne prouve pas à elle seule les heures réalisées.` : "Original conservé dans le dossier fournisseur.",
        emplacement: "CRM > Fournisseurs > dossier", lien: url ?? null,
        materiel: { ...r }, fichierDistant: path ? { bucket: "fournisseur-documents", path } : undefined,
      };
    }) };
  }
  if (regle === "satisfaction_envois") {
    let q = db.from("enquete_satisfaction_envois").select("apprenant_id, statut, traite_le").eq("statut", "envoye");
    if (ids) q = q.in("apprenant_id", ids); else { if (depuis) q = q.gt("traite_le", depuis); q = q.order("traite_le").limit(lot); }
    const { data, error } = await q; if (error) throw error;
    const n = await noms(db, (data ?? []).map((r: any) => r.apprenant_id));
    return { curseur: ids ? null : data?.length ? data[data.length - 1].traite_le : depuis, candidats: (data ?? []).map((r: any) => ({
      source_id: r.apprenant_id, date: r.traite_le,
      titre: `Enquête de satisfaction envoyée — ${n.get(r.apprenant_id) || r.apprenant_id}`,
      description: "Envoi confirmé par le transport e-mail (statut serveur « envoyé »).",
      emplacement: "CRM > Qualiopi > envois d'enquêtes", materiel: r,
    })) };
  }
  if (regle === "satisfaction_relances") {
    let q = db.from("enquete_satisfaction_relances").select("apprenant_id, statut, traite_le, envoi_initial_le").eq("statut", "envoye");
    if (ids) q = q.in("apprenant_id", ids); else { if (depuis) q = q.gt("traite_le", depuis); q = q.order("traite_le").limit(lot); }
    const { data, error } = await q; if (error) throw error;
    const n = await noms(db, (data ?? []).map((r: any) => r.apprenant_id));
    return { curseur: ids ? null : data?.length ? data[data.length - 1].traite_le : depuis, candidats: (data ?? []).map((r: any) => ({
      source_id: r.apprenant_id, date: r.traite_le,
      titre: `Relance de l'enquête de satisfaction — ${n.get(r.apprenant_id) || r.apprenant_id}`,
      description: `Relance unique confirmée par le transport e-mail ; enquête initiale envoyée le ${String(r.envoi_initial_le).slice(0, 10)}. Une relance ne vaut pas réponse.`,
      emplacement: "CRM > Qualiopi > envois d'enquêtes", materiel: r,
    })) };
  }
  if (regle === "reclamations") {
    const { data, error } = await sel("signalements_apprenants", "id, reference, type, statut, statut_modifie_le, created_at", "created_at");
    if (error) throw error;
    return { curseur: fin(data ?? [], "created_at"), candidats: (data ?? []).map((r: any) => ({
      source_id: r.id, date: r.created_at,
      titre: `Réclamation/signalement ${r.reference ?? ""} — statut ${r.statut ?? "?"}`,
      description: "Signalement réellement tracé ; chaque changement de statut crée une nouvelle version de la preuve.",
      emplacement: "CRM > Qualiopi > Indicateur 32", materiel: { statut: r.statut, statut_modifie_le: r.statut_modifie_le },
    })) };
  }
  if (regle === "reclamations_suivi") {
    const { data, error } = await sel("signalements_suivi", "id, signalement_id, nature, statut_apres, created_at", "created_at");
    if (error) throw error;
    return { curseur: fin(data ?? [], "created_at"), candidats: (data ?? []).map((r: any) => ({
      source_id: r.id, date: r.created_at, titre: `Suivi de réclamation — ${r.nature ?? ""}${r.statut_apres ? ` → ${r.statut_apres}` : ""}`,
      description: "Étape de suivi enregistrée (journal non modifiable).", emplacement: "CRM > Qualiopi > Indicateur 32", materiel: r,
    })) };
  }
  throw new Error(`règle non prise en charge : ${regle}`);
}

async function collecterSite(db: SupabaseClient, exec: string) {
  const html = await (await fetch(`${SITE}/`, { redirect: "follow" })).text();
  const parts: string[] = [html];
  const scripts: { src: string; sha: string; bytes: Uint8Array }[] = [];
  for (const src of scriptsPrincipaux(html)) {
    const r = await fetch(`${SITE}${src}`);
    if (!r.ok) throw new Error(`script ${src} inaccessible (${r.status})`);
    const bytes = new Uint8Array(await r.arrayBuffer());
    const sha = await sha256Hex(bytes);
    scripts.push({ src, sha, bytes }); parts.push(sha);
  }
  const hash = await sha256Hex(parts.join("\n"));
  const { data: deja, error: e0 } = await db.from("qualiopi_collecte_empreintes").select("preuve_id").eq("regle", "site_version").eq("source_id", "ftransport.fr").eq("version_hash", hash).maybeSingle();
  if (e0) throw e0;
  if (deja) return (await db.rpc("qualiopi_collecte_enregistrer", argsRpc(exec, "site_version", "ftransport.fr", hash, { titre: "", date: new Date().toISOString(), materiel: null, source_id: "ftransport.fr" }))).data;
  const now = new Date().toISOString();
  const dossier = `collecte/site/${now.slice(0, 10)}-${hash.slice(0, 12)}`;
  const fichiers: unknown[] = [];
  const htmlBytes = new TextEncoder().encode(html);
  const up = async (nom: string, bytes: Uint8Array, type: string, sha: string) => {
    const path = `${dossier}/${nom}`;
    const { error } = await db.storage.from("qualiopi-preuves").upload(path, bytes, { contentType: type, upsert: false });
    if (error && !/exists/i.test(error.message)) throw error;
    fichiers.push({ path, nom, type, taille: bytes.length, sha256: sha, ajoute_le: now.slice(0, 10), provenance: `Téléchargé par le serveur depuis ${SITE} le ${now}` });
  };
  await up("index.html", htmlBytes, "text/html", await sha256Hex(htmlBytes));
  for (const s of scripts) await up(s.src.split("/").pop()!, s.bytes, "application/javascript", s.sha);
  const { data, error } = await db.rpc("qualiopi_collecte_enregistrer", argsRpc(exec, "site_version", "ftransport.fr", hash, {
    source_id: "ftransport.fr", date: now, materiel: null,
    titre: `Version du site ftransport.fr détectée le ${now.slice(0, 10)}`,
    description: "Archive de la page et du code servis à cette date (le contenu visible est produit par ce code). Date = première détection par le serveur, pas date de mise en ligne. Ce n'est pas une capture d'écran.",
    emplacement: SITE, lien: SITE, fichiers,
  }));
  if (error) throw error;
  return data;
}

function argsRpc(exec: string, regle: string, id: string, hash: string, c: Candidat) {
  return {
    _execution_id: exec, _regle: regle, _source_id: id, _version_hash: hash, _titre: c.titre, _description: c.description ?? null,
    _date_evenement: c.date, _fichiers: c.fichiers ?? [], _emplacement: c.emplacement ?? null, _lien_url: c.lien ?? null, _source_libelle: null,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const cle = req.headers.get("x-collecte-cle");
  let autorise = false;
  if (cle) autorise = !!(await db.rpc("qualiopi_collecte_cle_valide", { _cle: cle })).data;
  else {
    const jwt = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    if (jwt) {
      const { data: u } = await db.auth.getUser(jwt);
      if (u?.user) autorise = !!(await db.rpc("has_role", { _user_id: u.user.id, _role: "admin" })).data;
    }
  }
  if (!autorise) return json({ error: "non autorisé" }, 401);

  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const t0 = Date.now();

  await db.from("qualiopi_collecte_executions").update({ statut: "interrompu", fin: new Date().toISOString(), erreur: "exécution précédente interrompue (reprise automatique)" })
    .eq("statut", "en_cours").lt("debut", new Date(Date.now() - 15 * 60_000).toISOString());
  const { data: execRow, error: eExec } = await db.from("qualiopi_collecte_executions").insert({ declencheur: parsed.data.declencheur }).select("id").single();
  if (eExec) return json({ error: eExec.message }, 500);
  const exec = execRow.id as string;
  const { data: cfg } = await db.from("qualiopi_collecte_config").select("lot_max").eq("id", 1).single();
  const lot = cfg?.lot_max ?? 300;

  const cpt: Record<string, Record<string, number>> = {};
  const inc = (r: string, k: string) => { (cpt[r] ||= {})[k] = (cpt[r][k] ?? 0) + 1; };
  let echecs = 0; let interrompu = false;

  let q = db.from("qualiopi_collecte_regles").select("code, curseur").eq("actif", true).order("code");
  if (parsed.data.regles?.length) q = q.in("code", parsed.data.regles);
  const { data: regles, error: eR } = await q;
  if (eR) return json({ error: eR.message }, 500);

  for (const r of regles ?? []) {
    if (Date.now() - t0 > BUDGET_MS) { interrompu = true; break; }
    try {
      if (r.code === "site_version") {
        const res = await collecterSite(db, exec);
        inc(r.code, Array.isArray(res) && res[0] ? res[0].action : "?");
        await db.from("qualiopi_collecte_regles").update({ derniere_execution: new Date().toISOString(), derniere_erreur: null }).eq("code", r.code);
        continue;
      }
      const { data: file, error: eF } = await db.from("qualiopi_collecte_file").select("id, source_id, tentatives").eq("regle", r.code).eq("statut", "a_traiter").order("id").limit(lot);
      if (eF) throw eF;
      const parId = new Map((file ?? []).map((f: any) => [f.source_id, f]));
      const evenements = parId.size ? await lire(db, r.code, null, [...parId.keys()], lot) : { candidats: [] as Candidat[] };
      const rappro = await lire(db, r.code, r.curseur, null, lot);
      const vus = new Set<string>();
      const duRappro = new Set(rappro.candidats.map((c) => c.source_id));
      let dernierCur: string | undefined;
      const marquer = async (id: string, statut: string, err?: string) => {
        const f = parId.get(id) as any;
        if (f) {
          const s = statut === "echec" ? prochainStatutEchec(f.tentatives) : statut;
          await db.from("qualiopi_collecte_file").update({ statut: s, tentatives: f.tentatives + (statut === "echec" ? 1 : 0), derniere_erreur: err ?? null, traite_le: new Date().toISOString() }).eq("id", f.id);
        } else if (statut === "echec") {
          await db.from("qualiopi_collecte_file").insert({ regle: r.code, source_id: id, tentatives: 1, derniere_erreur: err ?? null });
        }
      };
      // Événements dont la source ne correspond plus aux critères : ignorés, jamais transformés en preuve.
      const trouves = new Set(evenements.candidats.map((c) => c.source_id));
      for (const id of parId.keys()) if (!trouves.has(id)) { await marquer(id, "ignore"); inc(r.code, "ignore"); }
      for (const c of [...evenements.candidats, ...rappro.candidats]) {
        if (vus.has(c.source_id)) continue; vus.add(c.source_id);
        if (Date.now() - t0 > BUDGET_MS) { interrompu = true; break; }
        try {
          let materiel: unknown = c.materiel;
          if (c.fichierDistant) {
            const { data: blob, error } = await db.storage.from(c.fichierDistant.bucket).download(c.fichierDistant.path);
            if (error || !blob) throw Object.assign(new Error(`original inaccessible : ${error?.message ?? "absent"}`), { inaccessible: true });
            const sha = await sha256Hex(new Uint8Array(await blob.arrayBuffer()));
            materiel = { m: c.materiel, fichier_sha256: sha };
            c.description = `${c.description ?? ""} Empreinte SHA-256 de l'original au ${new Date().toISOString().slice(0, 10)} : ${sha}.`.trim();
          }
          const hash = await sha256Hex(canonique(materiel));
          const { data, error } = await db.rpc("qualiopi_collecte_enregistrer", argsRpc(exec, r.code, c.source_id, hash, c));
          if (error) throw error;
          inc(r.code, (data as any[])?.[0]?.action ?? "?");
          await marquer(c.source_id, "traite");
          if (duRappro.has(c.source_id) && c.cur) dernierCur = c.cur;
        } catch (e: any) {
          echecs++; inc(r.code, e?.inaccessible ? "source_inaccessible" : "echec");
          await db.from("qualiopi_collecte_journal").insert({ execution_id: exec, regle: r.code, source_id: c.source_id, action: e?.inaccessible ? "source_inaccessible" : "echec", detail: String(e?.message ?? e).slice(0, 500) });
          await marquer(c.source_id, "echec", String(e?.message ?? e).slice(0, 300));
          if (duRappro.has(c.source_id) && c.cur) dernierCur = c.cur;
        }
      }
      const maj: Record<string, unknown> = { derniere_execution: new Date().toISOString(), derniere_erreur: null };
      if (!interrompu && rappro.curseur) maj.curseur = rappro.curseur;
      else if (interrompu && dernierCur) maj.curseur = dernierCur; // reprise exacte au prochain passage
      await db.from("qualiopi_collecte_regles").update(maj).eq("code", r.code);
    } catch (e: any) {
      echecs++; inc(r.code, "echec_regle");
      const msg = String(e?.message ?? e).slice(0, 500);
      await db.from("qualiopi_collecte_regles").update({ derniere_execution: new Date().toISOString(), derniere_erreur: msg }).eq("code", r.code);
      await db.from("qualiopi_collecte_journal").insert({ execution_id: exec, regle: r.code, action: "echec", detail: msg });
    }
  }

  if (parsed.data.declencheur === "cron") await db.rpc("qualiopi_collecte_purger");
  // Documents à renouveler : détection des échéances, brouillons non signés, rappels J-30/J-7 (aucun envoi).
  if (parsed.data.declencheur === "cron") {
    const { error } = await db.rpc("qualiopi_renouvellements_detecter");
    if (error) console.error("[qualiopi-collecte] détection renouvellements", error.message);
  }
  // Relance unique des enquêtes de satisfaction (file et contrôles côté serveur, idempotent).
  if (parsed.data.declencheur === "cron") {
    try {
      await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/enquete-satisfaction-auto`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode: "relance" }),
      });
    } catch (e) { console.error("[qualiopi-collecte] relance enquêtes non lancée", e); }
  }
  const statut = interrompu ? "interrompu" : echecs ? "termine_avec_erreurs" : "termine";
  await db.from("qualiopi_collecte_executions").update({ fin: new Date().toISOString(), statut, compteurs: cpt, erreur: interrompu ? "budget de temps atteint : la suite reprendra au prochain passage" : null }).eq("id", exec);
  if (echecs) {
    await db.from("alertes_systeme").insert({ type: "qualiopi_collecte", titre: "Collecte Qualiopi : éléments non collectés", message: `${echecs} élément(s) en échec ou source inaccessible lors de la collecte du ${new Date().toISOString().slice(0, 10)}.`, details: JSON.stringify(cpt).slice(0, 4000) });
    await db.from("qualiopi_collecte_journal").insert({ execution_id: exec, action: "alerte", detail: `${echecs} échec(s)` });
  }
  return json({ ok: true, execution_id: exec, statut, compteurs: cpt });
});
