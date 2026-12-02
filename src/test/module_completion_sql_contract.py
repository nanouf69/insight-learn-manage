"""Contrat réel de la progression des modules sur PostgreSQL JETABLE uniquement.

Pourquoi : la régression 0193 (23502) est passée parce que les anciens tests
mockaient l'appel RPC ou lisaient le texte SQL par regex ; aucun n'exécutait la
fonction contre la vraie colonne completed_at NOT NULL DEFAULT now().

Ici :
- la table apprenant_module_completion (colonnes, NOT NULL, défauts, contraintes,
  déclencheurs, fonctions de déclencheur, RLS, politiques, droits) et les RPC
  publiques sont recopiées depuis le CATALOGUE réel (lecture seule) ou depuis
  l'instantané figé avant 0197 (src/test/fixtures/module_completion_schema_avant_0197.sql) ;
- les dépendances annexes (apprenants, réponses, rôles…) sont réduites aux
  colonnes lues par ces fonctions ;
- aucune écriture n'est faite hors de la base jetable.

Usage : python3 src/test/module_completion_sql_contract.py [--capture]
  --capture : écrit l'instantané du catalogue réel actuel (lecture seule).
Variable MIGRATION_0197 : chemin du SQL de correction (défaut : fichier du dépôt).
"""
import glob
import json
import os
import pathlib
import subprocess
import sys
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
FIX_AVANT = ROOT / 'src/test/fixtures/module_completion_schema_avant_0197.sql'
MIGRATION_0230 = ROOT / 'drizzle/migrations/0230_completion_source_serveur.sql'
MIGRATION_0232 = ROOT / 'drizzle/migrations/0232_validation_module_preuve_soumise.sql'
TABLE = 'apprenant_module_completion'
RPCS = ['save_module_completion', 'save_module_pages_progress', 'autovalidate_module_if_complete']

# ---------------------------------------------------------------- capture (lecture seule)
def live(q):
    return subprocess.check_output(['psql', '-X', '-At', '-v', 'ON_ERROR_STOP=1', '-c', q], text=True).strip()

def capture_live():
    out = []
    cols = live(f"""select string_agg(format('%I %s%s%s', a.attname, format_type(a.atttypid,a.atttypmod),
        case when d.adbin is not null then ' DEFAULT '||pg_get_expr(d.adbin,d.adrelid) else '' end,
        case when a.attnotnull then ' NOT NULL' else '' end), E',\\n  ' order by a.attnum)
        from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
        where a.attrelid='public.{TABLE}'::regclass and a.attnum>0 and not a.attisdropped""")
    out.append(f'CREATE TABLE public.{TABLE} (\n  {cols}\n);')
    for name, df in [l.split('\t', 1) for l in live(f"""select conname||E'\\t'||pg_get_constraintdef(oid) from pg_constraint
        where conrelid='public.{TABLE}'::regclass order by contype desc, conname""").splitlines()]:
        out.append(f'ALTER TABLE public.{TABLE} ADD CONSTRAINT {name} {df};')
    trig_fns = live(f"""select string_agg(distinct p.proname, ' ') from pg_trigger t join pg_proc p on p.oid=t.tgfoid
        where t.tgrelid='public.{TABLE}'::regclass and not t.tgisinternal""").split()
    for fn in trig_fns + RPCS:
        out.append(live(f"select pg_get_functiondef(oid) from pg_proc where proname='{fn}' and pronamespace='public'::regnamespace") + ';')
        acl = live(f"select coalesce(proacl::text,'') from pg_proc where proname='{fn}' and pronamespace='public'::regnamespace")
        out.append(f"REVOKE ALL ON FUNCTION public.{fn} FROM PUBLIC;" if acl else '')
        for g in [x for x in acl.strip('{}').split(',') if x]:
            grantee = g.split('=')[0] or 'PUBLIC'
            if grantee in ('PUBLIC', 'anon', 'authenticated', 'service_role'):
                out.append(f'GRANT EXECUTE ON FUNCTION public.{fn} TO {grantee};')
    out.append(live(f"""select string_agg(pg_get_triggerdef(oid), E';\\n') || ';' from pg_trigger
        where tgrelid='public.{TABLE}'::regclass and not tgisinternal"""))
    out.append(f'ALTER TABLE public.{TABLE} ENABLE ROW LEVEL SECURITY;')
    for pol in live(f"""select format('CREATE POLICY %I ON public.{TABLE} AS %s FOR %s TO %s%s%s;', polname,
          case when polpermissive then 'PERMISSIVE' else 'RESTRICTIVE' end,
          case polcmd when 'r' then 'SELECT' when 'a' then 'INSERT' when 'w' then 'UPDATE' when 'd' then 'DELETE' else 'ALL' end,
          (select string_agg(case when r=0 then 'public' else quote_ident(rolname) end, ',') from unnest(polroles) r left join pg_roles on pg_roles.oid=r),
          coalesce(' USING ('||pg_get_expr(polqual,polrelid)||')',''), coalesce(' WITH CHECK ('||pg_get_expr(polwithcheck,polrelid)||')',''))
          from pg_policy where polrelid='public.{TABLE}'::regclass order by polname""").splitlines():
        out.append(pol)
    acl = live(f"select relacl::text from pg_class where oid='public.{TABLE}'::regclass")
    for g in acl.strip('{}').split(','):
        grantee, rest = g.split('=')
        if grantee in ('anon', 'authenticated', 'service_role'):
            privs = {'a': 'INSERT', 'r': 'SELECT', 'w': 'UPDATE', 'd': 'DELETE'}
            p = [v for k, v in privs.items() if k in rest.split('/')[0]]
            out.append(f"GRANT {', '.join(p)} ON public.{TABLE} TO {grantee};")
    return '\n\n'.join(x for x in out if x)

# ---------------------------------------------------------------- base jetable
TEMP = tempfile.mkdtemp(prefix='amc-sql-', dir='/tmp'); os.chown(TEMP, 1000, 1000)
DATA = TEMP + '/data'; PORT = '55447'
AS_USER = ['setpriv', '--reuid=1000', '--regid=1000', '--clear-groups']

def sql(q, db='t'):
    if q.startswith('SET ROLE service_role;'):
        q = q.replace('SET ROLE service_role;', "SET ROLE service_role; SET request.jwt.claim.role='service_role';", 1)
    try:
        return subprocess.check_output(['psql', '-X', '-q', '-h', TEMP, '-p', PORT, '-U', 'lovable', '-d', db, '-At', '-v', 'ON_ERROR_STOP=1', '-c', q], text=True, stderr=subprocess.STDOUT).strip()
    except subprocess.CalledProcessError as error:
        print('\n'.join(line for line in error.output.splitlines() if line.startswith(('ERROR:', 'DETAIL:', 'CONTEXT:'))))
        raise

def err(q):
    try:
        sql(q); return None
    except subprocess.CalledProcessError as e:
        return e.output

STUBS = '''
CREATE SCHEMA auth; CREATE SCHEMA net;
DO $$BEGIN CREATE ROLE anon; EXCEPTION WHEN duplicate_object THEN NULL; END$$;
DO $$BEGIN CREATE ROLE authenticated; EXCEPTION WHEN duplicate_object THEN NULL; END$$;
DO $$BEGIN CREATE ROLE service_role; EXCEPTION WHEN duplicate_object THEN NULL; END$$;
GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
  (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid $$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ select nullif(current_setting('request.jwt.claim.role', true), '') $$;
CREATE TABLE net.appels(url text, body jsonb);
CREATE FUNCTION net.http_post(url text, headers jsonb, body jsonb) RETURNS bigint LANGUAGE sql AS $$ INSERT INTO net.appels VALUES (url, body) RETURNING 1::bigint $$;
CREATE TYPE public.app_role AS ENUM ('admin','moderator','user');
CREATE TABLE public.user_roles(user_id uuid, role app_role);
CREATE TABLE public.apprenants(id uuid PRIMARY KEY, auth_user_id uuid, type_apprenant text, formation_choisie text);
CREATE TABLE public.apprenant_connexions(apprenant_id uuid, user_id uuid, started_at timestamptz, last_seen_at timestamptz, last_action_at timestamptz, ended_at timestamptz);
CREATE TABLE public.comptes_test_techniques(apprenant_id uuid);
CREATE TABLE public.module_editor_state(module_id int, module_data jsonb);
CREATE TABLE public.module_admin_audit_log(module_id int, exercice_id text, question_id text, field text, created_at timestamptz);
CREATE TABLE public.quiz_lyon_cohortes(apprenant_id uuid);
CREATE TABLE public.quiz_instantane_exercices(module_id int, exercice_id int, actif boolean, active_le timestamptz);
CREATE TABLE public.quiz_instantanes_ouverture(apprenant_id uuid, exercice_id text, question_ids text[], corriges jsonb, generation int, created_at timestamptz);
CREATE TABLE public.module_regles_validation(module_id int, protection_serveur boolean, contient_questions boolean);
-- Présentes uniquement pour rejouer le candidat RLS configuration avec ce contrat réel.
CREATE TABLE public.bilan_future_opening(id int, open_to_new boolean);
CREATE TABLE public.bilan_identite_flags(module_id int, actif boolean);
CREATE TABLE public.bilan_snapshot_flags(module_id int, actif boolean);
CREATE TABLE public.reponses_apprenants(apprenant_id uuid, exercice_id text, reponses jsonb, status text, submitted_at timestamptz, created_at timestamptz DEFAULT now());
-- Lue par quiz_instantane_remises_non_prouvees (0314/0321, fin de module des quiz/Bilans à instantané).
CREATE TABLE public.bilan_projection_sources(module_bilan int, exercice_id int, historique_module int);
-- 0323 : recensement serveur des matières FC 81/82 et référence du code 82/104.
CREATE TABLE public.module_quiz_requis_serveur(module_id int, exercice_id int, ordre int, titre text, module_parent int);
CREATE TABLE public.bilan_code_reference_questions(module_id int, exercice_id int);
CREATE TABLE public.reponses_apprenants_historique(apprenant_id uuid, exercice_id text);
CREATE TABLE public.quiz_valide_reecritures_refusees(table_cible text, apprenant_id uuid, cle text, champs text[], auteur uuid);
CREATE TABLE public.donnees_eleves_suppressions(table_nom text, apprenant_id uuid, ligne jsonb, auteur_uid uuid, auteur_role text, compte_test boolean, motif text);
CREATE FUNCTION public.examens_blancs_preuve_soumission(uuid, int) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
GRANT SELECT ON public.reponses_apprenants, public.module_regles_validation, public.module_admin_audit_log, public.quiz_lyon_cohortes TO authenticated, service_role;
'''
# Fonctions lues par les politiques/déclencheurs, copiées telles quelles du catalogue réel.
DEPS = ['has_role', 'is_current_user_apprenant', 'est_compte_test', 'est_proprietaire_apprenant']

A = 'aaaaaaaa-0000-4000-8000-00000000000a'; U = 'bbbbbbbb-0000-4000-8000-00000000000b'
A2 = 'aaaaaaaa-0000-4000-8000-00000000002a'; U2 = 'bbbbbbbb-0000-4000-8000-00000000002b'
A3 = 'aaaaaaaa-0000-4000-8000-00000000003a'; U3 = 'bbbbbbbb-0000-4000-8000-00000000003b'
A4 = 'aaaaaaaa-0000-4000-8000-00000000004a'; U4 = 'bbbbbbbb-0000-4000-8000-00000000004b'
ADMIN = 'cccccccc-0000-4000-8000-00000000000c'
ISMAIL = 'c0844007-b999-4385-9665-918e5077c3b5'; UI = 'bbbbbbbb-0000-4000-8000-0000000000ff'

def learner(uid, q):
    return f"SET ROLE authenticated; SET request.jwt.claim.sub='{uid}'; SET request.jwt.claim.role='authenticated'; {q}"

def smc(uid, mod, completed, progress=0, details='NULL'):
    return learner(uid, f"SELECT status||'|'||progress||'|'||coalesce(completed_at::text,'NULL') FROM public.save_module_completion('{A}', {mod}, {str(completed).lower()}, {progress}, NULL, NULL, {details});")

def smc_for(aid, uid, mod, completed, progress=0, details='NULL'):
    return learner(uid, f"SELECT status||'|'||progress||'|'||coalesce(completed_at::text,'NULL') FROM public.save_module_completion('{aid}', {mod}, {str(completed).lower()}, {progress}, NULL, NULL, {details});")

def row(mod, aid=A):
    return sql(f"SELECT status||'|'||progress||'|'||coalesce(completed_at::text,'NULL') FROM {TABLE} WHERE apprenant_id='{aid}' AND module_id={mod}")

def build(db, schema_sql, migration=None):
    sql(f'CREATE DATABASE {db}', 'postgres')
    sql(STUBS, db)
    for fn in DEPS:
        sql(DEPS_SQL[fn], db)
    # Même visibilité que le journal réel : un élève ne voit pas les métadonnées admin.
    sql("ALTER TABLE public.module_admin_audit_log ENABLE ROW LEVEL SECURITY; CREATE POLICY audit_admin_only ON public.module_admin_audit_log FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'admin'));", db)
    sql(schema_sql, db)
    # Schéma réel déjà corrigé (après déploiement) : on teste ce qui tourne, sans rejouer 0197.
    deja = sql(f"SELECT NOT attnotnull FROM pg_attribute WHERE attrelid='public.{TABLE}'::regclass AND attname='completed_at'", db) == 't'
    if migration and not deja: sql(migration, db)
    print(f'[{db}] 0197', 'déjà présente dans le schéma réel' if deja else ('appliquée' if migration else 'non appliquée'))
    # 0230 (source serveur, validation exhaustive) : appliquée si absente du catalogue capturé.
    if migration and sql("SELECT count(*) FROM pg_proc WHERE proname='etat_completion_modules'", db) == '0':
        sql(MIGRATION_0230.read_text(), db); print(f'[{db}] 0230 appliquée')
        # 0230 redéfinit save_module_completion : rejouer ensuite 0232 (version déployée, md5 identique
        # au catalogue le 05/11), sinon la base jetable testerait une règle plus ancienne que la prod.
        sql(MIGRATION_0232.read_text(), db); print(f'[{db}] 0232 appliquée')
    # Candidat non déployé (revue avant migration) : MODULE_COMPLETION_CANDIDATE=/chemin.sql
    candidate_path = os.environ.get('MODULE_COMPLETION_CANDIDATE') or os.environ.get('MODULE_COMPLETION_READ_CANDIDATE')
    if migration and candidate_path:
        try:
            sql(pathlib.Path(candidate_path).read_text(), db)
        except subprocess.CalledProcessError as e:
            # Ne pas noyer la cause SQL sous la commande complète (plusieurs dizaines de Ko).
            print('ÉCHEC CANDIDAT — fin de la sortie PostgreSQL :\n' + e.output[-6000:])
            raise
        print(f'[{db}] candidat appliqué')
    if migration and os.environ.get('RLS_CONFIG_CANDIDATE'):
        sql((ROOT / 'docs/sql-revue/2026-11-07-rls-configuration-admin.sql').read_text(), db)
        print(f'[{db}] restrictions RLS configuration appliquées')
    sql(f"""INSERT INTO apprenants(id,auth_user_id,type_apprenant,formation_choisie) VALUES
      ('{A}','{U}','vtc-e','vtc-elearning'),('{A2}','{U2}','taxi-e','taxi-elearning'),
      ('{A3}','{U3}','ta-e','ta-elearning'),('{A4}','{U4}','va-e','va-elearning'),('{ISMAIL}','{UI}',NULL,NULL);
      INSERT INTO user_roles VALUES ('{ADMIN}','admin');
      INSERT INTO apprenant_connexions VALUES ('{A}','{U}',now(),now(),now(),NULL),('{A2}','{U2}',now(),now(),now(),NULL);
      INSERT INTO module_editor_state VALUES (2, '{{"exercices":[{{"questions":[{{"id":1}}]}}]}}');""", db)

class Avant0197(unittest.TestCase):
    """Reproduit la panne sur l'instantané figé du schéma de production avant correction."""
    def test_progression_refusee_23502_meme_sur_ligne_existante(self):
        global sql
        base = sql
        sql = lambda q, db='avant': base(q, db)
        try:
            e = err(smc(U, 2, False, 40))
            self.assertIn('23502', e or '') if e and 'SQLSTATE' in e else self.assertIn('null value in column "completed_at"', e or '')
            base(f"INSERT INTO {TABLE}(apprenant_id,module_id,status,progress) VALUES ('{A}',4,'in_progress',10)", 'avant')
            e2 = err(smc(U, 4, False, 50))
            self.assertIn('completed_at', e2 or '')
            self.assertEqual(base(f"SELECT progress FROM {TABLE} WHERE module_id=4", 'avant'), '10')
        finally:
            sql = base

class Apres0197(unittest.TestCase):
    """Contrat après correction : schéma réel actuel + SQL 0197, base jetable 't'."""
    def setUp(self):
        sql(f"SET app.suppression_eleve_autorisee='on'; ALTER TABLE {TABLE} DISABLE TRIGGER USER; DELETE FROM {TABLE}; ALTER TABLE {TABLE} ENABLE TRIGGER USER; DELETE FROM reponses_apprenants; DELETE FROM net.appels; DELETE FROM module_admin_audit_log;")
        if os.environ.get('MODULE_COMPLETION_CANDIDATE'):
            sql("ALTER TABLE module_completion_validations DISABLE TRIGGER USER; DELETE FROM module_completion_validations; ALTER TABLE module_completion_validations ENABLE TRIGGER USER;")
        sql("DELETE FROM module_regles_validation; DELETE FROM module_editor_state; INSERT INTO module_editor_state VALUES (2, '{\"exercices\":[{\"questions\":[{\"id\":1}]}]}');")

    def test_01_nouvelle_progression_sans_fausse_date(self):
        self.assertEqual(sql(smc(U, 2, False, 40)), 'in_progress|40|NULL')
        self.assertEqual(row(2), 'in_progress|40|NULL')

    def test_02_ligne_existante_via_on_conflict(self):
        sql(smc(U, 2, False, 40))
        self.assertEqual(sql(smc(U, 2, False, 60)), 'in_progress|60|NULL')
        self.assertEqual(sql(smc(U, 2, False, 10)), 'in_progress|60|NULL')  # jamais de recul

    def test_03_ligne_heritee_date_creation_conservee_et_non_lue_comme_fin(self):
        sql(f"INSERT INTO {TABLE}(apprenant_id,module_id,status,progress,completed_at) VALUES ('{A}',2,'in_progress',20,'2026-09-01T10:00:00Z')")
        self.assertTrue(sql(smc(U, 2, False, 30)).startswith('in_progress|30|2026-09-01'))
        sql(f"INSERT INTO reponses_apprenants VALUES ('{A}','module_2_exo_1','{{\"1\":\"B\"}}')")
        res = sql(smc(U, 2, True, 100))
        self.assertTrue(res.startswith('completed|100|'))
        self.assertNotIn('2026-09-01', res)  # vraie date de validation, pas l'ancienne date de création

    def test_04_validation_reelle_relecture_puis_repetition_inchangee(self):
        e = err(smc(U, 2, True, 100))
        self.assertIn('MODULE_INCOMPLET', e or '')
        self.assertEqual(row(2), '')
        sql(f"INSERT INTO reponses_apprenants VALUES ('{A}','module_2_exo_1','{{\"1\":\"B\"}}')")
        t0 = sql('SELECT now()::text')
        res = sql(smc(U, 2, True, 100))
        self.assertTrue(res.startswith('completed|100|'))
        relu = sql(learner(U, f"SELECT status||'|'||progress||'|'||completed_at::text FROM {TABLE} WHERE apprenant_id='{A}' AND module_id=2"))
        self.assertEqual(relu, res)  # accusé réel = relecture élève sous RLS
        self.assertGreaterEqual(res.split('|')[2], t0[:19])
        self.assertEqual(sql(smc(U, 2, True, 100)), res)
        self.assertEqual(sql(smc(U, 2, False, 5)), res)  # progression après validation : ne rouvre pas

    def test_05_zero_ou_cent_pourcent_non_valide_sans_fin(self):
        self.assertEqual(sql(smc(U, 2, False, 0)), 'in_progress|0|NULL')
        self.assertEqual(sql(smc(U, 2, False, 100)), 'in_progress|100|NULL')

    def test_06_mauvais_compte_et_ismail_refuses(self):
        self.assertIn('not authorized', err(learner(U2, f"SELECT public.save_module_completion('{A}', 2, false, 10)")) or '')
        self.assertIn('not authorized', err(learner(U, f"SELECT public.save_module_completion('{ISMAIL}', 2, false, 10)")) or '')
        self.assertEqual(row(2), ''); self.assertEqual(row(2, ISMAIL), '')
        self.assertIn('permission denied', err(f"SET ROLE anon; SELECT public.save_module_completion('{A}', 2, false, 10)") or '')

    def test_07_ancienne_app_appels_partiels_et_pages(self):
        self.assertEqual(sql(learner(U, f"SELECT status||'|'||coalesce(completed_at::text,'NULL') FROM public.save_module_completion(_apprenant_id => '{A}', _module_id => 2, _completed => false)")), 'in_progress|NULL')
        self.assertEqual(sql(learner(U, f"SELECT status||'|'||coalesce(completed_at::text,'NULL') FROM public.save_module_pages_progress('{A}', 7, '[1,2]'::jsonb, 30)")), 'in_progress|NULL')
        self.assertEqual(sql(learner(U, f"SELECT pages_completees::text FROM public.save_module_pages_progress('{A}', 7, '[3]'::jsonb, 40)")), '[1, 2, 3]')

    def test_08_termine_sans_date_impossible_admin_deblocage_ok(self):
        self.assertIn('amc_terminee_a_une_date', err(f"INSERT INTO {TABLE}(apprenant_id,module_id,status,progress,completed_at) VALUES ('{A}',3,'completed',100,NULL)") or '')
        sql(learner(ADMIN, f"INSERT INTO {TABLE}(apprenant_id,module_id,status,progress,completed_at,score_obtenu,score_max) VALUES ('{A}',3,'completed',100,now(),0,0) ON CONFLICT (apprenant_id,module_id) DO UPDATE SET status='completed'"))
        self.assertTrue(row(3).startswith('completed|100|'))

    def test_09_autovalidation_preuve_complete(self):
        sql(smc(U, 2, False, 50))
        sql(f"INSERT INTO reponses_apprenants VALUES ('{A}','module_2_exo_1','{{\"1\":\"B\"}}')")
        self.assertEqual(sql(f"SET ROLE service_role; SELECT validated FROM public.autovalidate_module_if_complete('{A}', 2, 1)"), 't')
        self.assertTrue(row(2).startswith('completed|100|'))
        # Le total transmis par le navigateur n'est plus une autorité ; le rejeu est idempotent.
        self.assertEqual(sql(f"SET ROLE service_role; SELECT validated FROM public.autovalidate_module_if_complete('{A}', 2, 2)"), 't' if os.environ.get('MODULE_COMPLETION_CANDIDATE') else 'f')

    def test_10_date_terminee_historique_intacte(self):
        sql(f"INSERT INTO {TABLE}(apprenant_id,module_id,status,progress,completed_at) VALUES ('{A}',2,'completed',100,'2026-09-17T08:00:00Z')")
        self.assertEqual(sql(smc(U, 2, False, 3)), 'completed|100|2026-09-17 08:00:00+00')
        self.assertEqual(sql(smc(U, 2, True, 100)), 'completed|100|2026-09-17 08:00:00+00')

    # ---- 0230 : validation exhaustive, progression asynchrone, source serveur unique
    def _d(self, answers, qrc=()):
        items = []
        for q, rep in answers.items():
            rc = '[]' if q in qrc else '"A"'
            items.append('{"exerciceId":1,"questionId":%d,"reponseCorrecte":%s,"reponseEleve":%s}' % (q, rc, rep))
        return "'[" + ",".join(items) + "]'::jsonb"

    def test_11_premiere_validation_refusee_si_qcm_vide(self):
        sql(f"INSERT INTO reponses_apprenants VALUES ('{A}','module_2_exo_1','{{\"1-1\":\"B\"}}')")
        e = err(smc(U, 2, True, 100, self._d({1: '"B"', 2: 'null', 3: '""'})))
        self.assertIn('2 question(s) QCM sans réponse', e or '')
        self.assertEqual(row(2), '')

    def test_12_qrc_vide_et_reponse_deja_enregistree_acceptees(self):
        sql(f"INSERT INTO reponses_apprenants VALUES ('{A}','module_2_exo_1','{{\"1-1\":\"B\",\"1-2\":[\"C\"]}}','submitted',now())")
        res = sql(smc(U, 2, True, 100, self._d({1: '"B"', 2: 'null', 3: 'null'}, qrc=(3,))))
        self.assertTrue(res.startswith('completed|100|'))

    def test_16_brouillon_ou_soumission_partielle_ne_prouve_pas(self):
        sql(f"INSERT INTO reponses_apprenants VALUES ('{A}','module_2_exo_1','{{\"1-1\":\"B\",\"1-2\":[\"C\"]}}','in_progress',NULL)")
        self.assertIn('1 question(s) QCM sans réponse', err(smc(U, 2, True, 100, self._d({1: '"B"', 2: 'null'}))) or '')
        sql(f"INSERT INTO reponses_apprenants VALUES ('{A}','module_2_exo_1','{{\"1-2\":[\"C\"]}}','submitted',now())")
        self.assertIn('2 question(s) QCM sans réponse', err(smc(U, 2, True, 100, self._d({1: 'null', 2: 'null'}))) or '')
        self.assertEqual(row(2), '')

    def test_13_modules_facultatifs_et_deja_termines_inchanges(self):
        sql("INSERT INTO module_regles_validation VALUES (3, false, true)")
        sql(f"INSERT INTO reponses_apprenants VALUES ('{A}','module_3_exo_1','{{\"1-1\":\"B\"}}')")
        self.assertTrue(sql(smc(U, 3, True, 100, self._d({1: '"B"', 2: 'null'}))).startswith('completed|100|'))
        sql(f"INSERT INTO {TABLE}(apprenant_id,module_id,status,progress,completed_at,details) VALUES ('{A}',4,'completed',100,'2026-09-17T08:00:00Z','[]')")
        self.assertEqual(sql(smc(U, 4, True, 100, self._d({1: 'null'}))), 'completed|100|2026-09-17 08:00:00+00')
        sql("DELETE FROM module_regles_validation")

    def test_14_sauvegarde_asynchrone_tardive_ne_vide_pas_une_reponse(self):
        sql(smc(U, 2, False, 60, self._d({1: '"B"', 2: '"C"'})))
        sql(smc(U, 2, False, 30, self._d({1: 'null', 2: '"D"'})))  # ancien envoi arrivé après
        got = sql(f"SELECT string_agg(d->>'questionId'||'='||coalesce(d->>'reponseEleve','∅'), ',' ORDER BY (d->>'questionId')::int) FROM {TABLE}, jsonb_array_elements(details) d WHERE apprenant_id='{A}' AND module_id=2")
        self.assertEqual(got, '1=B,2=D')
        self.assertEqual(row(2), 'in_progress|60|NULL')

    def test_15_etat_serveur_meme_verdict_pour_eleve_admin_refus_autre_compte(self):
        sql(f"INSERT INTO {TABLE}(apprenant_id,module_id,status,progress,completed_at,details) VALUES ('{A}',2,'completed',100,now(),{self._d({1: '"B"', 2: 'null'})}),('{A}',5,'completed',100,now(),{self._d({1: '"B"'})})")
        q = f"SELECT string_agg(module_id||':'||coalesce(preuve_complete::text,'∅')||':'||status_effectif||':'||round(progress_effectif), ',' ORDER BY module_id) FROM public.etat_completion_modules('{A}')"
        self.assertEqual(sql(learner(U, q)), '2:false:in_progress:50,5:true:completed:100')
        self.assertEqual(sql(learner(ADMIN, q)), '2:false:in_progress:50,5:true:completed:100')
        self.assertIn(sql(learner(U2, q)) or '', ('',))  # RLS : aucun module d'un autre élève
        # Soumission serveur entière : preuve sans modifier la copie
        sql(f"INSERT INTO reponses_apprenants VALUES ('{A}','module_2_exo_1','{{\"1-1\":\"B\",\"1-2\":\"A\"}}','submitted',now())")
        self.assertTrue(sql(learner(U, q)).startswith('2:true:completed:100'))
        self.assertEqual(sql(f"SELECT details->1->>'reponseEleve' IS NULL FROM {TABLE} WHERE apprenant_id='{A}' AND module_id=2"), 't')
        self.assertIn('permission denied', err(f"SET ROLE anon; SELECT * FROM public.etat_completion_modules('{A}')") or '')

    # ---- Candidat 06/11 : canon serveur, snapshot et scénarios VTC/TAXI/TA/VA.
    def _canon_deux_exercices(self, module=2):
        sql(f"DELETE FROM module_editor_state WHERE module_id={module}; INSERT INTO module_editor_state VALUES ({module}, '{{\"exercices\":[{{\"id\":1,\"questions\":[{{\"id\":1,\"choix\":[{{\"lettre\":\"A\",\"correct\":true}}]}}]}},{{\"id\":2,\"questions\":[{{\"id\":2,\"choix\":[{{\"lettre\":\"A\",\"correct\":true}}]}}]}}]}}');")

    @unittest.skipUnless(os.environ.get('MODULE_COMPLETION_CANDIDATE'), 'candidat non chargé')
    def test_17_exercice_entier_omis_refuse_puis_snapshot_idempotent_immuable(self):
        self._canon_deux_exercices()
        un = "'[{\"exerciceId\":1,\"questionId\":1,\"reponseCorrecte\":\"A\",\"reponseEleve\":\"Z\"}]'::jsonb"
        self.assertIn('1 question(s) QCM', err(smc(U, 2, True, 100, un)) or '')
        self.assertEqual(row(2), '')
        deux = "'[{\"exerciceId\":1,\"questionId\":1,\"reponseCorrecte\":\"A\",\"reponseEleve\":\"Z\"},{\"exerciceId\":2,\"questionId\":2,\"reponseCorrecte\":\"A\",\"reponseEleve\":\"Y\"}]'::jsonb"
        # Réalisation complète acceptée même si toutes les réponses sont fausses : aucun seuil de score.
        premier = sql(smc(U, 2, True, 100, deux))
        self.assertTrue(premier.startswith('completed|100|'))
        self.assertEqual(sql(f"SELECT questions_requises||'|'||questions_prouvees||'|'||preuve_complete||'|'||jsonb_array_length(perimetre) FROM module_completion_validations WHERE apprenant_id='{A}' AND module_id=2"), '2|2|true|2')
        self.assertEqual(sql(smc(U, 2, True, 100, "'[]'::jsonb")), premier)
        self.assertEqual(sql(f"SELECT count(*) FROM module_completion_validations WHERE apprenant_id='{A}' AND module_id=2"), '1')
        self.assertIn('PREUVE_VALIDATION_IMMUTABLE', err(f"UPDATE module_completion_validations SET perimetre='[]' WHERE apprenant_id='{A}' AND module_id=2") or '')
        self.assertIn('PREUVE_VALIDATION_IMMUTABLE', err(f"DELETE FROM module_completion_validations WHERE apprenant_id='{A}' AND module_id=2") or '')
        self.assertEqual(sql(learner(U2, f"SELECT count(*) FROM module_completion_validations WHERE apprenant_id='{A}'")), '0')
        self.assertEqual(sql(learner(ADMIN, f"SELECT count(*) FROM module_completion_validations WHERE apprenant_id='{A}'")), '1')

    @unittest.skipUnless(os.environ.get('MODULE_COMPLETION_CANDIDATE'), 'candidat non chargé')
    def test_18_le_client_ne_transforme_pas_un_qcm_canonique_en_qrc(self):
        sql("DELETE FROM module_editor_state WHERE module_id=2; INSERT INTO module_editor_state VALUES (2, '{\"exercices\":[{\"id\":1,\"questions\":[{\"id\":1,\"choix\":[{\"lettre\":\"A\",\"correct\":true}]}]}]}');")
        faux_qrc = "'[{\"exerciceId\":1,\"questionId\":1,\"reponseCorrecte\":[],\"reponseEleve\":\"A\"}]'::jsonb"
        # Le canon impose une question requise même si le navigateur la déclare QRC.
        self.assertEqual(sql(f"SELECT questions_requises||'|'||questions_manquantes FROM public.module_completion_analyse_preuves('{A}',2,{faux_qrc})"), '1|0')
        sans_reponse = "'[{\"exerciceId\":1,\"questionId\":1,\"reponseCorrecte\":[],\"reponseEleve\":null}]'::jsonb"
        self.assertIn('MODULE_INCOMPLET', err(smc(U, 2, True, 100, sans_reponse)) or '')
        self.assertEqual(row(2), '')

    @unittest.skipUnless(os.environ.get('MODULE_COMPLETION_CANDIDATE'), 'candidat non chargé')
    def test_19_autovalidation_total_navigateur_trop_faible_ne_suffit_pas(self):
        self._canon_deux_exercices()
        un = "'[{\"exerciceId\":1,\"questionId\":1,\"reponseCorrecte\":\"A\",\"reponseEleve\":\"A\"}]'::jsonb"
        sql(smc(U, 2, False, 50, un))
        got = sql(f"SET ROLE service_role; SELECT answered||'|'||total||'|'||validated FROM public.autovalidate_module_if_complete('{A}',2,1)")
        self.assertEqual(got, '1|2|false')
        self.assertTrue(row(2).startswith('in_progress|50|'))
        deux = "'[{\"exerciceId\":1,\"questionId\":1,\"reponseCorrecte\":\"A\",\"reponseEleve\":\"A\"},{\"exerciceId\":2,\"questionId\":2,\"reponseCorrecte\":\"A\",\"reponseEleve\":\"B\"}]'::jsonb"
        sql(smc(U, 2, False, 100, deux))
        self.assertEqual(sql(f"SET ROLE service_role; SELECT validated FROM public.autovalidate_module_if_complete('{A}',2,1)"), 't')

    @unittest.skipUnless(os.environ.get('MODULE_COMPLETION_CANDIDATE'), 'candidat non chargé')
    def test_20_ajout_apres_premiere_soumission_acquis_non_requis(self):
        sql("DELETE FROM module_editor_state WHERE module_id=2; INSERT INTO module_editor_state VALUES (2, '{\"exercices\":[{\"id\":1,\"questions\":[{\"id\":1,\"choix\":[{\"lettre\":\"A\"}]}]}]}');")
        sql(f"INSERT INTO reponses_apprenants VALUES ('{A}','module_2_exo_1','{{\"1-1\":\"A\"}}','submitted','2026-01-02T10:00:00Z')")
        sql("UPDATE module_editor_state SET module_data='{\"exercices\":[{\"id\":1,\"questions\":[{\"id\":1,\"choix\":[{\"lettre\":\"A\"}]},{\"id\":2,\"choix\":[{\"lettre\":\"A\"}]}]}]}' WHERE module_id=2;")
        sql("INSERT INTO module_admin_audit_log VALUES (2,'1','2','question_added','2026-01-03T10:00:00Z')")
        details = "'[{\"exerciceId\":1,\"questionId\":1,\"reponseCorrecte\":\"A\",\"reponseEleve\":\"A\"}]'::jsonb"
        self.assertTrue(sql(smc(U, 2, True, 100, details)).startswith('completed|100|'))
        self.assertEqual(sql(f"SELECT questions_requises FROM module_completion_validations WHERE apprenant_id='{A}' AND module_id=2"), '1')

    @unittest.skipUnless(os.environ.get('MODULE_COMPLETION_CANDIDATE'), 'candidat non chargé')
    def test_21_matrice_vtc_taxi_ta_va_exercice_omis_puis_complet(self):
        self._canon_deux_exercices()
        un = "'[{\"exerciceId\":1,\"questionId\":1,\"reponseCorrecte\":\"A\",\"reponseEleve\":\"A\"}]'::jsonb"
        deux = "'[{\"exerciceId\":1,\"questionId\":1,\"reponseCorrecte\":\"A\",\"reponseEleve\":\"A\"},{\"exerciceId\":2,\"questionId\":2,\"reponseCorrecte\":\"A\",\"reponseEleve\":\"B\"}]'::jsonb"
        for aid, uid, filiere in [(A,U,'vtc'),(A2,U2,'taxi'),(A3,U3,'ta'),(A4,U4,'va')]:
            with self.subTest(filiere=filiere):
                self.assertIn('MODULE_INCOMPLET', err(smc_for(aid, uid, 2, True, 100, un)) or '')
                self.assertEqual(row(2, aid), '')
                self.assertTrue(sql(smc_for(aid, uid, 2, True, 100, deux)).startswith('completed|100|'))
                self.assertEqual(sql(f"SELECT questions_requises||'|'||questions_prouvees FROM module_completion_validations WHERE apprenant_id='{aid}' AND module_id=2"), '2|2')

    @unittest.skipUnless(os.environ.get('MODULE_COMPLETION_CANDIDATE'), 'candidat non chargé')
    def test_22_deux_validations_concurrentes_une_seule_date_et_preuve(self):
        from concurrent.futures import ThreadPoolExecutor
        sql("DELETE FROM module_editor_state WHERE module_id=2; INSERT INTO module_editor_state VALUES (2, '{\"exercices\":[{\"id\":1,\"questions\":[{\"id\":1,\"choix\":[{\"lettre\":\"A\"}]}]}]}');")
        details = "'[{\"exerciceId\":1,\"questionId\":1,\"reponseCorrecte\":\"A\",\"reponseEleve\":\"A\"}]'::jsonb"
        with ThreadPoolExecutor(max_workers=2) as pool:
            resultats = list(pool.map(lambda _: sql(smc(U, 2, True, 100, details)), range(2)))
        self.assertEqual(resultats[0], resultats[1])
        self.assertEqual(sql(f"SELECT count(*) FROM module_completion_validations WHERE apprenant_id='{A}' AND module_id=2"), '1')

    @unittest.skipUnless(os.environ.get('MODULE_COMPLETION_CANDIDATE'), 'candidat non chargé')
    def test_23_snapshot_nouveau_ne_rouvre_pas_avec_ajout_ulterieur(self):
        sql("DELETE FROM module_editor_state WHERE module_id=2; INSERT INTO module_editor_state VALUES (2, '{\"exercices\":[{\"id\":1,\"questions\":[{\"id\":1,\"choix\":[{\"lettre\":\"A\"}]}]}]}');")
        details = "'[{\"exerciceId\":1,\"questionId\":1,\"reponseCorrecte\":\"A\",\"reponseEleve\":\"A\"}]'::jsonb"
        sql(smc(U, 2, True, 100, details))
        sql("UPDATE module_editor_state SET module_data='{\"exercices\":[{\"id\":1,\"questions\":[{\"id\":1,\"choix\":[{\"lettre\":\"A\"}]},{\"id\":2,\"choix\":[{\"lettre\":\"A\"}]}]}]}' WHERE module_id=2;")
        got = sql(learner(U, f"SELECT questions_requises||'|'||questions_prouvees||'|'||preuve_complete||'|'||status_effectif FROM public.etat_completion_modules('{A}') WHERE module_id=2"))
        self.assertEqual(got, '1|1|true|completed')

    @unittest.skipUnless(os.environ.get('MODULE_COMPLETION_CANDIDATE'), 'candidat non chargé')
    def test_24_details_nuls_et_seul_premier_exercice_soumis_ne_contournent_pas(self):
        self._canon_deux_exercices()
        sql(f"INSERT INTO reponses_apprenants VALUES ('{A}','module_2_exo_1','{{\"1-1\":\"A\"}}','submitted',now())")
        self.assertIn('1 question(s) QCM', err(smc(U, 2, True, 100, 'NULL')) or '')
        self.assertEqual(row(2), '')


class Garde0308(unittest.TestCase):
    """0308 : aucun nombre ni liste du navigateur ne remplace les remises d'origine serveur."""
    def setUp(self):
        if sql("SELECT count(*) FROM pg_proc WHERE proname='garde_ecriture_directe_releve_module'") == '0':
            self.skipTest('0308 absente')
        Apres0197.setUp(self)
        ed = '{"exercices":[{"id":1,"titre":"Quiz Un","questions":[{"id":1}]},{"id":2,"titre":"Quiz Deux","questions":[{"id":2}]},' \
             '{"id":3,"titre":"Quiz Inactif","actif":false,"questions":[{"id":3}]},{"id":4,"titre":"Quiz Vide","deletedQuestionIds":[4],"questions":[{"id":4}]}]}'
        sql(f"DELETE FROM module_editor_state; INSERT INTO module_editor_state VALUES (2, '{ed}'), (5, '{ed}'), (3, '{ed}')")

    def remise(self, ex, aid=A, status='submitted', exo=None):
        sub = 'now()' if status == 'submitted' else 'NULL'
        sql(f"INSERT INTO reponses_apprenants VALUES ('{aid}','{exo or f'module_2_exo_{ex}'}','{{\"{ex}-{ex}\":\"A\"}}','{status}',{sub})")

    def details(self, *exos):
        return "'" + json.dumps([{"exerciceId": e, "questionId": e, "reponseCorrecte": "A", "reponseEleve": "A"} for e in exos]) + "'::jsonb"

    def test_01_details_tronques_par_le_navigateur_refuses_quiz_nomme(self):
        self.remise(1)
        e = err(smc(U, 2, True, 100, self.details(1))) or ''
        self.assertIn('quiz non remis', e); self.assertIn('« Quiz Deux »', e)
        self.assertNotIn('Quiz Inactif', e); self.assertNotIn('Quiz Vide', e)
        self.assertEqual(row(2), '')

    def test_02_details_nuls_sur_ligne_tronquee_refuses(self):
        self.remise(1)
        sql(smc(U, 2, False, 50, self.details(1)))
        self.assertIn('« Quiz Deux »', err(smc(U, 2, True, 100, 'NULL')) or '')
        self.assertTrue(row(2).startswith('in_progress'))

    def test_03_toutes_les_remises_d_origine_valident(self):
        self.remise(1); self.remise(2)
        self.assertTrue(sql(smc(U, 2, True, 100, self.details(1, 2))).startswith('completed|100|'))

    def test_04_brouillon_revision_autre_compte_ne_prouvent_pas(self):
        self.remise(1); self.remise(2, status='draft')
        self.remise(2, exo='module_2_revision_exo_2'); self.remise(2, aid=A2)
        self.assertIn('« Quiz Deux »', err(smc(U, 2, True, 100, self.details(1, 2))) or '')

    def test_05_ecriture_directe_eleve_refusee_admin_autorise(self):
        e = err(learner(U, f"INSERT INTO {TABLE}(apprenant_id,module_id,status,progress,completed_at) VALUES ('{A}',2,'completed',100,now())"))
        self.assertIn('validation serveur obligatoire', e or '')
        sql(smc(U, 2, False, 10))
        e = err(learner(U, f"UPDATE {TABLE} SET status='completed', progress=100, completed_at=now() WHERE apprenant_id='{A}' AND module_id=2"))
        self.assertIn('validation serveur obligatoire', e or '')
        self.assertTrue(row(2).startswith('in_progress'))
        sql(learner(ADMIN, f"UPDATE {TABLE} SET status='completed', progress=100, completed_at=now() WHERE apprenant_id='{A}' AND module_id=2"))
        self.assertTrue(row(2).startswith('completed|100|'))

    def test_06_autovalidation_total_navigateur_inaccessible_a_l_eleve(self):
        self.remise(1)
        self.assertIn('permission denied', err(learner(U, f"SELECT * FROM public.autovalidate_module_if_complete('{A}', 2, 1)")) or '')
        self.assertIn('permission denied', err(f"SET ROLE anon; SELECT * FROM public.autovalidate_module_if_complete('{A}', 2, 1)") or '')
        # Même par le service, un total trop faible ne contourne pas les remises manquantes.
        self.assertIn('« Quiz Deux »', err(f"SET ROLE service_role; SELECT * FROM public.autovalidate_module_if_complete('{A}', 2, 1)") or '')
        self.assertEqual(row(2), '')

    def test_07_facultatifs_bilans_examen_et_deja_termines_inchanges(self):
        sql("INSERT INTO module_regles_validation VALUES (3, false, true)")
        sql(f"INSERT INTO reponses_apprenants VALUES ('{A}','module_3_exo_1','{{\"1-1\":\"B\"}}')")
        self.assertTrue(sql(smc(U, 3, True, 100, self.details(1))).startswith('completed|100|'))
        sql(f"INSERT INTO reponses_apprenants VALUES ('{A}','module_5_exo_1','{{\"1-1\":\"B\"}}')")
        self.assertTrue(sql(smc(U, 5, True, 100, self.details(1))).startswith('completed|100|'))
        sql(f"INSERT INTO {TABLE}(apprenant_id,module_id,status,progress,completed_at,details) VALUES ('{A}',4,'completed',100,'2026-09-17T08:00:00Z','[]')")
        sql("INSERT INTO module_editor_state SELECT 4, module_data FROM module_editor_state WHERE module_id=2")
        self.assertEqual(sql(smc(U, 4, True, 100, self.details(1))), 'completed|100|2026-09-17 08:00:00+00')
        sql("DELETE FROM module_regles_validation")


class RemiseVerifiee(unittest.TestCase):
    """Chemin réel submit_quiz_attempt (copié du catalogue) → save_module_completion.
    Sans candidat : documente la faille 0308 (remise vide acceptée). Avec le candidat
    docs/sql-revue/2026-11-27-remise-quiz-verifiee.sql : couverture serveur exacte exigée."""
    ED = '{"exercices":[{"id":1,"titre":"Quiz Un","questions":[{"id":11},{"id":12}]},{"id":2,"titre":"Quiz Deux","questions":[{"id":21},{"id":22,"actif":false}]}]}'

    def setUp(self):
        if sql("SELECT count(*) FROM pg_proc WHERE proname='submit_quiz_attempt'") == '0':
            self.skipTest('submit_quiz_attempt réel non chargé (catalogue indisponible)')
        if sql("SELECT count(*) FROM pg_proc WHERE proname='garde_ecriture_directe_releve_module'") == '0':
            self.skipTest('0308 absente')
        Apres0197.setUp(self)
        sql("""ALTER TABLE reponses_apprenants ADD COLUMN IF NOT EXISTS id uuid DEFAULT gen_random_uuid(),
               ADD COLUMN IF NOT EXISTS user_id uuid, ADD COLUMN IF NOT EXISTS exercice_type text,
               ADD COLUMN IF NOT EXISTS score numeric, ADD COLUMN IF NOT EXISTS completed boolean,
               ADD COLUMN IF NOT EXISTS updated_at timestamptz, ADD COLUMN IF NOT EXISTS bonnes_reponses int,
               ADD COLUMN IF NOT EXISTS total_questions int;
               CREATE UNIQUE INDEX IF NOT EXISTS ra_unique ON reponses_apprenants(apprenant_id, exercice_id);
               DELETE FROM reponses_apprenants; DELETE FROM module_editor_state; DELETE FROM module_regles_validation;""")
        sql(f"INSERT INTO module_editor_state VALUES (2, '{self.ED}')")
        self.cand = sql("SELECT count(*) FROM pg_proc WHERE proname='quiz_remise_verifiee'") != '0'
        if self.cand:
            sql("ALTER TABLE quiz_remises_anterieures_figees DISABLE TRIGGER trg_quiz_remises_figees_append_only; DELETE FROM quiz_remises_anterieures_figees; ALTER TABLE quiz_remises_anterieures_figees ENABLE TRIGGER trg_quiz_remises_figees_append_only")

    def soumettre(self, ex, rep, uid=U, aid=A, score=20, bonnes=99, total=1):
        return learner(uid, f"SELECT status FROM public.submit_quiz_attempt('{aid}','module_2_exo_{ex}','quiz','{json.dumps(rep, ensure_ascii=False)}'::jsonb,{score},{bonnes},{total})")

    def valider(self, uid=U, aid=A):
        return smc_for(aid, uid, 2, True, 100, "'[]'::jsonb")

    def figer(self):
        sql("""INSERT INTO quiz_remises_anterieures_figees(apprenant_id, exercice_id, empreinte_reponses, submitted_at)
               SELECT apprenant_id, exercice_id, md5(reponses::text), submitted_at FROM reponses_apprenants
                WHERE exercice_id ~ '^module_\\d+_exo_\\d+$' AND status='submitted' AND submitted_at IS NOT NULL
                  AND public.reponse_enregistree(reponses) ON CONFLICT DO NOTHING""")

    def need(self):
        if not self.cand: self.skipTest('candidat remise vérifiée non chargé')

    def test_00_faille_0308_remise_vide_acceptee_sans_candidat(self):
        if self.cand: self.skipTest('candidat chargé')
        # Remise totalement vide : refusée par l'ancien contrôle « au moins une réponse dans le module ».
        sql(self.soumettre(1, {}, total=2)); sql(self.soumettre(2, {}, total=1))
        self.assertIn('aucune réponse enregistrée', err(self.valider()) or '')
        # Faille constatée sur la règle réelle 0308 : une seule réponse sur trois questions suffit.
        self.assertEqual(sql(self.soumettre(1, {"1-11": "A"}, total=2)), 'submitted')
        self.assertTrue(sql(self.valider()).startswith('completed|100|'))

    def test_01_remise_vide_avec_score_total_navigateur_refusee(self):
        self.need()
        sql(self.soumettre(1, {}, score=20, bonnes=2, total=2)); sql(self.soumettre(2, {}, score=20, bonnes=1, total=1))
        e = err(self.valider()) or ''
        self.assertIn('non vérifiable par le serveur', e); self.assertIn('« Quiz Un »', e); self.assertIn('« Quiz Deux »', e)
        self.assertEqual(row(2), '')

    def test_02_reponse_vide_ou_question_omise_refusee(self):
        self.need()
        sql(self.soumettre(1, {"1-11": "A", "1-12": ""})); sql(self.soumettre(2, {"2-21": "B"}))
        self.assertIn('« Quiz Un »', err(self.valider()) or '')
        sql(f"DELETE FROM reponses_apprenants WHERE exercice_id='module_2_exo_1'")
        sql(self.soumettre(1, {"1-11": "A"}))
        self.assertIn('« Quiz Un »', err(self.valider()) or '')

    def test_03_couverture_exacte_valide_score_et_total_ignores(self):
        self.need()
        sql(self.soumettre(1, {"1-11": "A", "1-12": ["B", "C"]}, score=0, bonnes=0, total=0))
        sql(self.soumettre(2, {"2-21": "réponse libre"}, score=0, bonnes=0, total=999))
        self.assertTrue(sql(self.valider()).startswith('completed|100|'))

    def test_04_cles_d_un_autre_quiz_ou_liste_alteree_ne_couvrent_pas(self):
        self.need()
        sql(self.soumettre(1, {"2-21": "A", "1-99": "A", "11": "A", "12": "B"})); sql(self.soumettre(2, {"2-21": "B"}))
        self.assertIn('« Quiz Un »', err(self.valider()) or '')

    def test_05_mauvais_compte_brouillon_revision_ne_prouvent_pas(self):
        self.need()
        self.assertIn('Not allowed', err(self.soumettre(1, {"1-11": "A", "1-12": "B"}, uid=U2)) or '')
        sql(self.soumettre(1, {"1-11": "A", "1-12": "B"}, uid=U2, aid=A2)); sql(self.soumettre(2, {"2-21": "B"}, uid=U2, aid=A2))
        sql(f"""INSERT INTO reponses_apprenants(apprenant_id,exercice_id,reponses,status,submitted_at) VALUES
              ('{A}','module_2_exo_1','{{"1-11":"A","1-12":"B"}}','in_progress',NULL),
              ('{A}','module_2_revision_exo_2','{{"2-21":"B"}}','submitted',now())""")
        e = err(self.valider()) or ''
        self.assertIn('quiz non remis au serveur', e); self.assertIn('« Quiz Un »', e); self.assertIn('« Quiz Deux »', e)

    def test_06_remise_anterieure_figee_acceptee_tant_qu_inchangee(self):
        self.need()
        # Bilan projeté : clés affichées différentes du contenu serveur, remise réelle existante.
        sql(f"""INSERT INTO reponses_apprenants(apprenant_id,exercice_id,reponses,status,submitted_at) VALUES
              ('{A}','module_2_exo_1','{{"1-501":"A","1-502":"C"}}','submitted','2026-11-20T10:00:00Z'),
              ('{A}','module_2_exo_2','{{"2-21":"B"}}','submitted','2026-11-20T10:05:00Z')""")
        self.assertIn('« Quiz Un »', err(self.valider()) or '')
        self.figer()
        self.assertTrue(sql(self.valider()).startswith('completed|100|'))

    def test_07_remise_figee_reecrite_ensuite_n_est_plus_acceptee(self):
        self.need()
        sql(f"""INSERT INTO reponses_apprenants(apprenant_id,exercice_id,reponses,status,submitted_at) VALUES
              ('{A}','module_2_exo_1','{{"1-501":"A"}}','submitted','2026-11-20T10:00:00Z')""")
        self.figer()
        sql(self.soumettre(1, {"1-501": "Z"}))  # même date conservée par COALESCE, réponses différentes
        sql(self.soumettre(2, {"2-21": "B"}))
        self.assertIn('« Quiz Un »', err(self.valider()) or '')

    def test_08_remise_vide_ancienne_jamais_figee(self):
        self.need()
        sql(f"""INSERT INTO reponses_apprenants(apprenant_id,exercice_id,reponses,status,submitted_at) VALUES
              ('{A}','module_2_exo_1','{{}}','submitted','2026-11-20T10:00:00Z'),
              ('{A}','module_2_exo_2','{{"2-21":""}}','submitted','2026-11-20T10:00:00Z')""")
        self.figer()
        self.assertEqual(sql("SELECT count(*) FROM quiz_remises_anterieures_figees"), '0')
        self.assertIn('« Quiz Un »', err(self.valider()) or '')

    def test_09_registre_append_only_et_inaccessible_aux_eleves(self):
        self.need()
        sql(f"""INSERT INTO reponses_apprenants(apprenant_id,exercice_id,reponses,status,submitted_at) VALUES
              ('{A}','module_2_exo_1','{{"1-501":"A"}}','submitted','2026-11-20T10:00:00Z')""")
        self.figer()
        self.assertIn('ajout seul', err("UPDATE quiz_remises_anterieures_figees SET empreinte_reponses='x'") or '')
        self.assertIn('ajout seul', err("DELETE FROM quiz_remises_anterieures_figees") or '')
        self.assertIn('permission denied', err(learner(U, "SELECT * FROM quiz_remises_anterieures_figees")) or '')
        self.assertIn('permission denied', err(learner(U, f"INSERT INTO quiz_remises_anterieures_figees VALUES ('{A}','module_2_exo_2','x',now())")) or '')
        self.assertIn('permission denied', err(learner(U, f"SELECT public.quiz_remise_verifiee('{A}',2,'1')")) or '')

    def test_10_reponses_et_scores_existants_jamais_modifies(self):
        self.need()
        sql(self.soumettre(1, {}, score=17, bonnes=3, total=5)); sql(self.soumettre(2, {"2-21": "B"}, score=4, bonnes=1, total=1))
        avant = sql("SELECT md5(string_agg(exercice_id||reponses::text||coalesce(score::text,'')||status||submitted_at::text, ',' ORDER BY exercice_id)) FROM reponses_apprenants")
        err(self.valider())
        self.assertEqual(sql("SELECT md5(string_agg(exercice_id||reponses::text||coalesce(score::text,'')||status||submitted_at::text, ',' ORDER BY exercice_id)) FROM reponses_apprenants"), avant)

    def test_11_facultatifs_et_bilans_examen_hors_regle(self):
        self.need()
        sql(f"INSERT INTO module_editor_state VALUES (5, '{self.ED}')")
        sql(f"INSERT INTO reponses_apprenants(apprenant_id,exercice_id,reponses,status,submitted_at) VALUES ('{A}','module_5_exo_1','{{\"1-11\":\"A\"}}','submitted',now())")
        self.assertTrue(sql(smc(U, 5, True, 100, "'[]'::jsonb")).startswith('completed|100|'))


def main():
    if '--capture' in sys.argv:
        print(capture_live()); return
    global DEPS_SQL
    have_live = bool(os.environ.get('PGHOST'))
    DEPS_SQL = {fn: (live(f"select pg_get_functiondef(oid) from pg_proc where proname='{fn}' and pronamespace='public'::regnamespace") + ';') if have_live
                else (ROOT / f'src/test/fixtures/fn_{fn}.sql').read_text() for fn in DEPS}
    # Après déploiement de 0230, les RPC capturées appellent ces aides : on les recopie d'abord.
    if have_live:
        for fn in ['reponse_enregistree', 'fusion_details_progression', 'quiz_lyon_seuil', 'quiz_lyon_reponses_completes', 'quiz_instantane_remises_non_prouvees', 'module_quiz_requis_actifs']:
            d = live(f"select pg_get_functiondef(oid) from pg_proc where proname='{fn}' and pronamespace='public'::regnamespace")
            if d: DEPS.append(fn); DEPS_SQL[fn] = d + ';'
    mig = os.environ.get('MIGRATION_0197') or (sorted(glob.glob(str(ROOT / 'drizzle/migrations/0197_*.sql'))) or [None])[0]
    if not mig: raise SystemExit('SQL 0197 introuvable')
    migration = pathlib.Path(mig).read_text()
    schema_now = capture_live() if have_live else FIX_AVANT.read_text()
    subprocess.run(AS_USER + ['initdb', '-D', DATA, '-A', 'trust', '--no-locale', '-U', 'lovable'], check=True, stdout=subprocess.DEVNULL)
    subprocess.run(AS_USER + ['pg_ctl', '-D', DATA, '-l', TEMP + '/pg.log', '-o', f'-k {TEMP} -p {PORT} -h ""', '-w', 'start'], check=True, stdout=subprocess.DEVNULL)
    try:
        build('avant', FIX_AVANT.read_text())
        build('t', schema_now, migration)
        if have_live:
            # 0230/0232 rejouées par build() pour etat_completion_modules : les RPC réelles actuelles reprennent la main.
            for fn in RPCS:
                sql(live(f"select pg_get_functiondef(oid) from pg_proc where proname='{fn}' and pronamespace='public'::regnamespace") + ';')
            print('[t] RPC réelles actuelles rechargées :', ', '.join(RPCS))
            sql(live("select pg_get_functiondef('public.submit_quiz_attempt(uuid,text,text,jsonb,numeric,integer,integer)'::regprocedure)") + ';')
            sql("GRANT EXECUTE ON FUNCTION public.submit_quiz_attempt(uuid,text,text,jsonb,numeric,integer,integer) TO authenticated; GRANT INSERT, UPDATE ON public.reponses_apprenants TO authenticated")
            print('[t] submit_quiz_attempt réel chargé')
        for extra in [x for x in os.environ.get('MODULE_COMPLETION_EXTRA', '').split(':') if x]:
            sql(pathlib.Path(extra).read_text()); print('[t] SQL supplémentaire appliqué :', extra)
        print('schéma source :', 'catalogue réel actuel' if have_live else 'instantané avant 0197', '| SQL appliqué :', mig)
        suite = unittest.TestSuite([unittest.defaultTestLoader.loadTestsFromTestCase(c) for c in (Avant0197, Apres0197, Garde0308, RemiseVerifiee)])
        if not unittest.TextTestRunner(verbosity=2).run(suite).wasSuccessful(): raise SystemExit(1)
    finally:
        subprocess.run(AS_USER + ['pg_ctl', '-D', DATA, '-m', 'immediate', 'stop'], stdout=subprocess.DEVNULL)

if __name__ == '__main__':
    main()
