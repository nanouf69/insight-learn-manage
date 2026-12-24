"""Contrat des inscriptions multiples sur PostgreSQL JETABLE uniquement (aucune écriture réelle).

La table apprenants (colonnes, contraintes d'unicité, politiques), session_apprenants, sessions,
audit_journal, apprenant_connexions et les fonctions lues sont recopiées du CATALOGUE réel en
lecture seule, puis la migration candidate est appliquée DEUX fois (rejouable).
Usage : python3 src/test/multi_inscriptions_sql_contract.py
"""
import os, pathlib, shutil, subprocess, tempfile, unittest, threading

ROOT = pathlib.Path(__file__).resolve().parents[2]
MIGRATION = ROOT / 'docs/sql-revue/2026-12-24-multi-inscriptions.sql'
TEMP = tempfile.mkdtemp(prefix='mi-sql-', dir='/tmp'); os.chown(TEMP, 1000, 1000)
DATA = TEMP + '/data'; PORT = '55461'
AS_USER = ['setpriv', '--reuid=1000', '--regid=1000', '--clear-groups']
ENV = {k: v for k, v in os.environ.items() if not k.startswith(('PG', 'SUPABASE', 'VITE_', 'LOVABLE_'))}
INITDB = os.path.realpath(shutil.which('initdb')); PG_CTL = os.path.realpath(shutil.which('pg_ctl'))

def live(q):
    return subprocess.check_output(['psql', '-X', '-At', '-v', 'ON_ERROR_STOP=1', '-c', q], text=True).strip()

def table_ddl(t):
    cols = live(f"""select string_agg(format('%I %s%s%s', a.attname, format_type(a.atttypid,a.atttypmod),
        case when d.adbin is not null and pg_get_expr(d.adbin,d.adrelid) not like 'nextval%' then ' DEFAULT '||pg_get_expr(d.adbin,d.adrelid) else '' end,
        case when a.attnotnull and (d.adbin is null or pg_get_expr(d.adbin,d.adrelid) not like 'nextval%') then ' NOT NULL' else '' end), E',\\n  ' order by a.attnum)
        from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
        where a.attrelid='public.{t}'::regclass and a.attnum>0 and not a.attisdropped""")
    out = [f'CREATE TABLE public.{t} (\n  {cols}\n);']
    for line in live(f"""select conname||E'\\t'||pg_get_constraintdef(oid) from pg_constraint
        where conrelid='public.{t}'::regclass and contype in ('p','u','c') order by contype, conname""").splitlines():
        n, d = line.split('\t', 1); out.append(f'ALTER TABLE public.{t} ADD CONSTRAINT {n} {d};')
    return '\n'.join(out)

def fn(name):
    return live(f"select string_agg(pg_get_functiondef(oid), E';\\n') from pg_proc where proname='{name}' and pronamespace='public'::regnamespace") + ';'

def policies(t):
    return '\n'.join(live(f"""select format('CREATE POLICY %I ON public.{t} AS %s FOR %s TO %s%s%s;', polname,
      case when polpermissive then 'PERMISSIVE' else 'RESTRICTIVE' end,
      case polcmd when 'r' then 'SELECT' when 'a' then 'INSERT' when 'w' then 'UPDATE' when 'd' then 'DELETE' else 'ALL' end,
      (select string_agg(case when r=0 then 'public' else quote_ident(rolname) end, ',') from unnest(polroles) r left join pg_roles on pg_roles.oid=r),
      coalesce(' USING ('||pg_get_expr(polqual,polrelid)||')',''), coalesce(' WITH CHECK ('||pg_get_expr(polwithcheck,polrelid)||')',''))
      from pg_policy where polrelid='public.{t}'::regclass order by polname""").splitlines())

def sql(q, db='t'):
    return subprocess.check_output(['psql', '-X', '-q', '-h', TEMP, '-p', PORT, '-U', 'lovable', '-d', db, '-At', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose', '-c', q], env=ENV, text=True, stderr=subprocess.STDOUT).strip()

def err(q):
    try: sql(q); return None
    except subprocess.CalledProcessError as e: return e.output

STUBS = '''
CREATE SCHEMA auth;
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE TYPE public.app_role AS ENUM ('admin','moderator','user');
CREATE TABLE public.user_roles(user_id uuid, role app_role);
CREATE TABLE public.comptes_test_techniques(apprenant_id uuid);
CREATE TABLE public.profiles(user_id uuid, email text);
CREATE TABLE public.apprenant_examen_timers(apprenant_id uuid, started_at timestamptz, duree_secondes int);
CREATE TABLE public.exam_attempts_v2(apprenant_id uuid, started_at timestamptz, finished_at timestamptz);
CREATE SEQUENCE public.audit_journal_event_id_seq;
'''
ADMIN = 'cccccccc-0000-4000-8000-00000000000c'
P = 'aaaaaaaa-0000-4000-8000-000000000001'; UP = 'bbbbbbbb-0000-4000-8000-000000000001'   # personne multi
M = 'aaaaaaaa-0000-4000-8000-000000000002'; UM = 'bbbbbbbb-0000-4000-8000-000000000002'   # mono-inscrit
X = 'aaaaaaaa-0000-4000-8000-000000000003'; UX = 'bbbbbbbb-0000-4000-8000-000000000003'   # autre personne
S1 = 'dddddddd-0000-4000-8000-000000000001'; S2 = 'dddddddd-0000-4000-8000-000000000002'
SP = 'dddddddd-0000-4000-8000-000000000003'

def as_user(uid, q): return f"SET ROLE authenticated; SET request.jwt.claim.sub='{uid}'; {q}"
def op(n): return f'eeeeeeee-0000-4000-8000-{n:012d}'
def ajouter(n, donnees, source=P, uid=ADMIN):
    return as_user(uid, f"SELECT public.ajouter_inscription_formation('{op(n)}','{source}','{donnees}'::jsonb)")
def val(q): return sql(q)

def build():
    sql('CREATE DATABASE t', 'postgres'); sql(STUBS)
    for t in ['apprenants', 'sessions', 'session_apprenants', 'audit_journal', 'apprenant_connexions']:
        sql(table_ddl(t))
    sql("ALTER TABLE public.audit_journal ALTER COLUMN event_id SET DEFAULT nextval('audit_journal_event_id_seq')")
    for f in ['has_role', 'est_compte_test', 'est_proprietaire_apprenant', 'apprenant_examen_blanc_en_cours',
              'garde_email_apprenant_compte', 'appliquer_email_apprenant', 'check_max_apprenants_per_session']:
        sql(fn(f))
    sql("""CREATE TRIGGER trg_00_garde_email_compte BEFORE UPDATE ON public.apprenants FOR EACH ROW EXECUTE FUNCTION garde_email_apprenant_compte();
           CREATE TRIGGER enforce_max_apprenants BEFORE INSERT OR UPDATE ON public.session_apprenants FOR EACH ROW EXECUTE FUNCTION check_max_apprenants_per_session();
           ALTER TABLE public.apprenants ENABLE ROW LEVEL SECURITY;
           GRANT SELECT, INSERT, UPDATE ON public.apprenants TO authenticated; GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;""")
    sql(policies('apprenants'))
    sql(f"""INSERT INTO user_roles VALUES ('{ADMIN}','admin');
      INSERT INTO sessions(id, nom, date_debut, date_fin, type_session) VALUES
        ('{S1}','Formation Continue VTC - janvier','2027-01-12','2027-01-13','formation'),
        ('{S2}','Formation Continue VTC - mars','2027-03-09','2027-03-10','formation'),
        ('{SP}','Session pleine','2027-02-01','2027-02-02','formation');
      INSERT INTO apprenants(id, nom, prenom, email, auth_user_id, statut, formation_choisie, type_apprenant, date_debut_formation, date_fin_formation, telephone) VALUES
        ('{P}','DUPONT','Fictif','fictif.dupont@example.test','{UP}','inscrit','vtc-elearning','vtc-e','2026-09-01','2026-12-31','0600000000'),
        ('{M}','MONO','Seul','mono@example.test','{UM}','inscrit','taxi','taxi','2026-10-01','2026-12-01',NULL),
        ('{X}','AUTRE','Personne','autre@example.test','{UX}','inscrit','vtc','vtc','2026-10-01','2026-12-01',NULL);
      INSERT INTO profiles VALUES ('{UP}','fictif.dupont@example.test');
      INSERT INTO apprenant_connexions(id, apprenant_id, user_id, started_at, last_action_at) VALUES (gen_random_uuid(),'{P}','{UP}',now()-interval '5 minutes',now());""")
    for i in range(18):
        sql(f"INSERT INTO apprenants(id,nom,prenom) VALUES (gen_random_uuid(),'PLEIN','n{i}'); INSERT INTO session_apprenants(id,session_id,apprenant_id) SELECT gen_random_uuid(),'{SP}',id FROM apprenants WHERE prenom='n{i}'")
    avant = sql("SELECT md5(string_agg((to_jsonb(a) - 'dossier_principal_id')::text, '|' ORDER BY id)) FROM apprenants a")
    sql(MIGRATION.read_text()); sql(MIGRATION.read_text())   # rejouable
    apres = sql("SELECT md5(string_agg((to_jsonb(a) - 'dossier_principal_id')::text, '|' ORDER BY id)) FROM apprenants a")
    assert apres == avant, 'la migration a modifié des fiches existantes'
    print('[t] migration appliquée deux fois ; lignes existantes inchangées :', sql("SELECT count(*) FROM apprenants WHERE dossier_principal_id IS NOT NULL") == '0')

FC1 = '{"formation_choisie":"continue-vtc","type_apprenant":"vtc","statut":"inscrit","mode_financement":"personnel","montant_ttc":"200","session_id":"%s","date_debut_formation":"2027-01-12","date_fin_formation":"2027-01-13","heures_totales":"14","modules_autorises":[81,5]}' % S1
FC2 = FC1.replace(S1, S2).replace('2027-01-12', '2027-03-09').replace('2027-01-13', '2027-03-10')
TAXI = '{"formation_choisie":"taxi-elearning","type_apprenant":"taxi-e","statut":"inscrit","mode_financement":"cpf","date_debut_formation":"2027-01-05","date_fin_formation":"2027-04-30","date_debut_cours_en_ligne":"2027-01-05","date_fin_cours_en_ligne":"2027-04-30"}'

class Contrat(unittest.TestCase):
    def test_01_non_admin_et_anonyme_refuses(self):
        self.assertIn('42501', err(ajouter(1, FC1, uid=UP)))
        self.assertIn('42501', err(ajouter(1, FC1, uid=UX)))
        self.assertIn('permission denied', err("SET ROLE anon; SELECT public.ajouter_inscription_formation(gen_random_uuid(),'%s','{}'::jsonb)" % P))
        self.assertEqual(val("SELECT count(*) FROM inscriptions_formations"), '0')

    def test_02_deuxieme_inscription_meme_identite_sans_compte(self):
        r = val(ajouter(2, FC1)); self.assertIn('"etat": "cree"', r); self.assertIn('"session_inscrite": true', r)
        row = val(f"SELECT nom||'|'||prenom||'|'||email||'|'||coalesce(auth_user_id::text,'NULL')||'|'||dossier_principal_id||'|'||formation_choisie||'|'||modules_autorises::text||'|'||source_inscription FROM apprenants WHERE dossier_principal_id='{P}'")
        self.assertEqual(row, f'DUPONT|Fictif|fictif.dupont@example.test|NULL|{P}|continue-vtc|{{81,5}}|ajout_formation')
        self.assertEqual(val(f"SELECT count(*) FROM session_apprenants sa JOIN apprenants a ON a.id=sa.apprenant_id WHERE sa.session_id='{S1}' AND a.dossier_principal_id='{P}'"), '1')
        # le dossier d'origine n'a pas bougé : compte, formation, dates
        self.assertEqual(val(f"SELECT auth_user_id||'|'||formation_choisie||'|'||date_debut_formation FROM apprenants WHERE id='{P}'"), f'{UP}|vtc-elearning|2026-09-01')

    def test_03_double_clic_et_rejeu_un_seul_dossier(self):
        r1 = val(ajouter(2, FC1)); self.assertIn('deja_cree', r1)
        self.assertEqual(val(f"SELECT count(*) FROM apprenants WHERE dossier_principal_id='{P}' AND formation_choisie='continue-vtc' AND date_debut_formation='2027-01-12'"), '1')
        # même contenu avec une AUTRE clé d'opération (formulaire rouvert) : doublon refusé
        self.assertIn('P0631', err(ajouter(30, FC1)))
        # même formation que le dossier d'origine, mêmes dates, sans session : doublon refusé aussi
        self.assertIn('P0631', err(ajouter(31, '{"formation_choisie":"VTC-elearning","date_debut_formation":"2026-09-01","date_fin_formation":"2026-12-31"}')))

    def test_04_concurrence_deux_ajouts_simultanes(self):
        out = []
        def go(n):
            try: out.append(val(ajouter(n, TAXI)))
            except subprocess.CalledProcessError as e: out.append(e.output)
        th = [threading.Thread(target=go, args=(n,)) for n in (40, 41, 40)]
        [t.start() for t in th]; [t.join() for t in th]
        self.assertEqual(val(f"SELECT count(*) FROM apprenants WHERE dossier_principal_id='{P}' AND formation_choisie='taxi-elearning'"), '1')
        self.assertEqual(sum('"etat": "cree"' in o for o in out), 1)

    def test_05_reinscription_autre_session_meme_formation_permise(self):
        self.assertIn('"etat": "cree"', val(ajouter(5, FC2)))
        self.assertEqual(val(f"SELECT count(*) FROM apprenants WHERE dossier_principal_id='{P}' AND formation_choisie='continue-vtc'"), '2')
        self.assertEqual(val(f"SELECT count(*) FROM apprenants WHERE id='{P}' OR dossier_principal_id='{P}'"), '4')

    def test_06_prospect_sans_place_et_session_pleine_en_attente(self):
        r = val(ajouter(6, '{"formation_choisie":"continue-taxi","statut":"prospect","session_id":"%s"}' % S1))
        self.assertIn('"session_inscrite": false', r)
        r = val(ajouter(7, '{"formation_choisie":"pratique-vtc","statut":"inscrit","session_id":"%s"}' % SP))
        self.assertIn('"liste_attente": true', r)

    def test_07_entrees_invalides_rien_enregistre(self):
        n = val("SELECT count(*) FROM apprenants")
        for d in ['{}', '{"formation_choisie":"x","statut":"admis"}', '{"formation_choisie":"x","mode_financement":"gratuit"}',
                  '{"formation_choisie":"x","date_debut_formation":"12/01/2027"}',
                  '{"formation_choisie":"x","date_debut_formation":"2027-02-01","date_fin_formation":"2027-01-01"}',
                  '{"formation_choisie":"x","session_id":"dddddddd-0000-4000-8000-0000000000ff"}']:
            self.assertIn('P0630', err(ajouter(70, d)), d)
        self.assertEqual(val("SELECT count(*) FROM apprenants"), n)

    def test_08_nom_prenom_toujours_unique_pour_les_fiches_independantes(self):
        self.assertIn('apprenants_nom_prenom_unique', err("INSERT INTO apprenants(id,nom,prenom) VALUES (gen_random_uuid(),'DUPONT','Fictif')"))
        self.assertIn('apprenants_auth_user_id_key', err(f"UPDATE apprenants SET auth_user_id='{UP}' WHERE dossier_principal_id='{P}' AND formation_choisie='taxi-elearning'"))

    def test_09_mes_formations_seulement_les_siennes(self):
        self.assertEqual(val(as_user(UP, "SELECT count(*)||'|'||count(*) FILTER (WHERE actif) FROM public.mes_formations()")), '6|1')
        self.assertEqual(val(as_user(UM, "SELECT count(*)||'|'||bool_and(actif) FROM public.mes_formations()")), '1|true')
        self.assertEqual(val(as_user(UX, "SELECT count(*) FROM public.mes_formations() WHERE formation_choisie LIKE 'continue%'")), '0')
        self.assertEqual(val(as_user('bbbbbbbb-0000-4000-8000-0000000000ee', "SELECT count(*) FROM public.mes_formations()")), '0')
        # lecture directe : l'élève ne voit que son dossier actif
        self.assertEqual(val(as_user(UP, "SELECT count(*) FROM apprenants")), '1')

    def test_10_bascule_refusee_vers_dossier_non_autorise(self):
        fc = val(f"SELECT id FROM apprenants WHERE dossier_principal_id='{P}' AND date_debut_formation='2027-01-12'")
        for uid, cible in [(UX, fc), (UM, fc), (UP, X), (UP, M)]:
            self.assertIn('P0632', err(as_user(uid, f"SELECT public.basculer_dossier_formation('{cible}')")))
        prospect = val(f"SELECT id FROM apprenants WHERE dossier_principal_id='{P}' AND statut='prospect'")
        self.assertIn('P0632', err(as_user(UP, f"SELECT public.basculer_dossier_formation('{prospect}')")))
        self.assertIn('permission denied', err(f"SET ROLE anon; SELECT public.basculer_dossier_formation('{fc}')"))
        self.assertIn('permission denied', err(as_user(UP, f"SELECT public.deplacer_compte_vers_dossier('{UP}','{fc}','{UP}','x')")))
        self.assertEqual(val(f"SELECT auth_user_id FROM apprenants WHERE id='{P}'"), UP)

    def test_11_examen_en_cours_bloque_la_bascule(self):
        fc = val(f"SELECT id FROM apprenants WHERE dossier_principal_id='{P}' AND date_debut_formation='2027-01-12'")
        sql(f"INSERT INTO exam_attempts_v2 VALUES ('{P}', now(), NULL)")
        self.assertIn('P0633', err(as_user(UP, f"SELECT public.basculer_dossier_formation('{fc}')")))
        sql("DELETE FROM exam_attempts_v2")

    def test_12_bascule_aller_retour_rejouable_et_acces_separes(self):
        fc = val(f"SELECT id FROM apprenants WHERE dossier_principal_id='{P}' AND date_debut_formation='2027-01-12'")
        self.assertIn('bascule', val(as_user(UP, f"SELECT public.basculer_dossier_formation('{fc}')")))
        self.assertIn('deja_actif', val(as_user(UP, f"SELECT public.basculer_dossier_formation('{fc}')")))
        self.assertEqual(val(f"SELECT coalesce(auth_user_id::text,'NULL') FROM apprenants WHERE id='{P}'"), 'NULL')
        self.assertEqual(val(f"SELECT count(*) FROM apprenants WHERE auth_user_id='{UP}'"), '1')
        # l'élève ne lit plus que le dossier choisi ; l'ancien n'est plus « à lui » pour les règles d'accès
        self.assertEqual(val(as_user(UP, "SELECT formation_choisie FROM apprenants")), 'continue-vtc')
        self.assertEqual(val(as_user(UP, f"SELECT public.est_proprietaire_apprenant('{fc}')||'|'||public.est_proprietaire_apprenant('{P}')")), 'true|false')
        # connexion du dossier quitté fermée, jamais supprimée
        self.assertEqual(val(f"SELECT count(*)||'|'||count(ended_at)||'|'||max(end_reason) FROM apprenant_connexions WHERE apprenant_id='{P}'"), '1|1|changement_formation')
        self.assertEqual(val("SELECT count(*) FROM audit_journal WHERE operation='dossier_formation.bascule'"), '1')
        self.assertEqual(val("SELECT email FROM profiles"), 'fictif.dupont@example.test')
        self.assertIn('bascule', val(as_user(UP, f"SELECT public.basculer_dossier_formation('{P}')")))
        self.assertEqual(val(f"SELECT auth_user_id FROM apprenants WHERE id='{P}'"), UP)

    def test_13_admin_active_un_dossier_et_non_admin_refuse(self):
        taxi = val(f"SELECT id FROM apprenants WHERE dossier_principal_id='{P}' AND formation_choisie='taxi-elearning'")
        self.assertIn('42501', err(as_user(UX, f"SELECT public.admin_activer_dossier_compte('{taxi}')")))
        self.assertIn('bascule', val(as_user(ADMIN, f"SELECT public.admin_activer_dossier_compte('{taxi}')")))
        self.assertEqual(val(f"SELECT auth_user_id FROM apprenants WHERE id='{taxi}'"), UP)
        self.assertIn('bascule', val(as_user(ADMIN, f"SELECT public.admin_activer_dossier_compte('{P}')")))
        sql("INSERT INTO apprenants(id,nom,prenom) VALUES ('aaaaaaaa-0000-4000-8000-0000000000aa','SANS','Compte')")
        self.assertIn('P0634', err(as_user(ADMIN, "SELECT public.admin_activer_dossier_compte('aaaaaaaa-0000-4000-8000-0000000000aa')")))

    def test_14_adresse_unique_pour_toute_la_personne(self):
        taxi = val(f"SELECT id FROM apprenants WHERE dossier_principal_id='{P}' AND formation_choisie='taxi-elearning'")
        self.assertIn('P0570', err(f"UPDATE apprenants SET email='autre@example.test' WHERE id='{taxi}'"))
        self.assertIn('P0570', err(f"UPDATE apprenants SET email='autre@example.test' WHERE id='{P}'"))
        self.assertIn('P0573', err(f"SELECT public.appliquer_email_apprenant('{taxi}','fictif.dupont@example.test','nouveau@example.test')"))
        sql(f"SELECT public.appliquer_email_apprenant('{P}','fictif.dupont@example.test','nouveau@example.test')")
        self.assertEqual(val(f"SELECT count(DISTINCT email)||'|'||min(email) FROM apprenants WHERE id='{P}' OR dossier_principal_id='{P}'"), '1|nouveau@example.test')
        self.assertEqual(val("SELECT email FROM profiles"), 'nouveau@example.test')
        # fiche indépendante sans compte : modification directe toujours possible (comportement inchangé)
        sql("UPDATE apprenants SET email='x@example.test' WHERE id='aaaaaaaa-0000-4000-8000-0000000000aa'")
        # mono-inscrit : parcours de changement inchangé
        sql(f"SELECT public.appliquer_email_apprenant('{M}','mono@example.test','mono2@example.test')")
        self.assertEqual(val(f"SELECT email FROM apprenants WHERE id='{M}'"), 'mono2@example.test')

    def test_15_dossier_supprime_ou_annule_libere_la_reinscription(self):
        fc2 = val(f"SELECT id FROM apprenants WHERE dossier_principal_id='{P}' AND date_debut_formation='2027-03-09'")
        self.assertIn('P0631', err(ajouter(150, FC2)))
        sql(f"UPDATE apprenants SET abandonnee=true WHERE id='{fc2}'")
        self.assertIn('"etat": "cree"', val(ajouter(151, FC2.replace(S2, ''))))  # mêmes dates, sans session
        self.assertIn('P0632', err(as_user(UP, f"SELECT public.basculer_dossier_formation('{fc2}')")))

    def test_16_journal_reserve_aux_administrateurs(self):
        self.assertEqual(val(as_user(UP, "SELECT count(*) FROM inscriptions_formations")), '0')
        self.assertNotEqual(val(as_user(ADMIN, "SELECT count(*) FROM inscriptions_formations")), '0')
        self.assertIn('permission denied', err(as_user(ADMIN, f"INSERT INTO inscriptions_formations(operation_id,dossier_principal_id,apprenant_id,cle_doublon) VALUES (gen_random_uuid(),'{P}','{M}','x')")))
        self.assertEqual(val(f"SELECT count(*) FROM audit_journal WHERE operation='inscription_formation.ajout'"), val("SELECT count(*) FROM inscriptions_formations"))

def main():
    subprocess.run(AS_USER + [INITDB, '-D', DATA, '-A', 'trust', '--no-locale', '-U', 'lovable'], env=ENV, check=True, stdout=subprocess.DEVNULL)
    subprocess.run(AS_USER + [PG_CTL, '-D', DATA, '-l', TEMP + '/pg.log', '-o', f'-k {TEMP} -p {PORT} -h ""', '-w', 'start'], env=ENV, check=True, stdout=subprocess.DEVNULL)
    try:
        build()
        r = unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(Contrat))
        raise SystemExit(0 if r.wasSuccessful() else 1)
    finally:
        subprocess.run(AS_USER + [PG_CTL, '-D', DATA, '-m', 'immediate', 'stop'], env=ENV, stdout=subprocess.DEVNULL)

if __name__ == '__main__':
    main()
