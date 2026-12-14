"""Contrat jetable du report pratique groupé ; aucune donnée réelle."""
import json, os, pathlib, subprocess, tempfile, unittest
ROOT = pathlib.Path(__file__).resolve().parents[2]
TEMP = tempfile.mkdtemp(prefix='report-pratique-', dir='/tmp'); os.chown(TEMP, 1000, 1000)
DATA = TEMP + '/data'; PORT = '55474'
AS_USER = ['setpriv', '--reuid=1000', '--regid=1000', '--clear-groups']
ENV = {k: v for k, v in os.environ.items() if not k.startswith('PG')}
def psql(args): return subprocess.run(AS_USER + ['psql', '-h', TEMP, '-p', PORT, '-U', 'lovable', '-d', 't', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose'] + args, capture_output=True, text=True, env=ENV)
def sql(q, uid=None, role=None):
    prefix = (f"SET t.uid = '{uid}';" if uid else "SET t.uid = '';") + (f'SET ROLE {role};' if role else '')
    r = psql(['-qAt', '-c', prefix + q])
    if r.returncode: raise RuntimeError(r.stderr.strip())
    return r.stdout.strip()
BASE = """
CREATE SCHEMA auth; CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('t.uid', true), '')::uuid $$;
CREATE TYPE app_role AS ENUM ('admin','moderator','user');
CREATE TABLE user_roles (user_id uuid, role app_role);
CREATE FUNCTION has_role(_u uuid, _r app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id=_u AND role=_r) $$;
CREATE TABLE apprenants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nom text, prenom text, deleted_at timestamptz, resultat_examen_pratique text);
CREATE TABLE sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), type_session text);
CREATE TABLE session_apprenants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), apprenant_id uuid, session_id uuid, presence_pratique text);
CREATE TABLE reservations_pratique (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), apprenant_id uuid, date_choisie date);
CREATE TABLE planning_pratique_config (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), exam_date text, date_pratique text, extra_candidats text[], note_lettre_cma text, updated_at timestamptz DEFAULT now(), UNIQUE(exam_date,date_pratique));
GRANT SELECT ON user_roles TO authenticated;
"""
ADM = '99999999-9999-9999-9999-999999999999'
A = '11111111-1111-1111-1111-111111111111'
B = '22222222-2222-2222-2222-222222222222'
C = '33333333-3333-3333-3333-333333333333'
OP = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
def call(ids=(A,B), uid=ADM, role=None, op=OP):
    values = ','.join(f"'{x}'" for x in ids)
    q = f"SELECT deplacer_candidats_pratique('{op}',ARRAY[{values}]::uuid[],'26 janvier 2027','Du 22 fevrier au 5 mars 2027','30 mars 2027')"
    return json.loads(sql(q, uid, role))
class Contrat(unittest.TestCase):
    def setUp(self):
        sql("TRUNCATE pratique_deplacements, reservations_pratique, session_apprenants, sessions, planning_pratique_config, apprenants, user_roles")
        sql(f"INSERT INTO user_roles VALUES ('{ADM}','admin'); INSERT INTO apprenants(id,nom,prenom) VALUES ('{A}','DUPONT','Jean'),('{B}','MARTIN','Lea'),('{C}','AUTRE','Inchange')")
        sql(f"INSERT INTO sessions(type_session) VALUES ('pratique_vtc'); INSERT INTO session_apprenants(apprenant_id,session_id) SELECT '{A}',id FROM sessions")
        sql(f"INSERT INTO planning_pratique_config(exam_date,date_pratique,extra_candidats,note_lettre_cma) VALUES ('26 janvier 2027','Du 22 fevrier au 5 mars 2027',ARRAY['{A}','cma-extra:{B}','{C}','cma-extra:{C}'],'Note conservee')")
    def test_01_groupe_atomique_listes_statuts_journal_et_autres_donnees(self):
        r = call(); self.assertEqual((r['deplaces'],r['rejeu']), (2,False))
        self.assertEqual(sql("SELECT string_agg(id||':'||coalesce(resultat_examen_pratique,''),',' ORDER BY id) FROM apprenants"), f'{A}:deplace,{B}:deplace,{C}:')
        self.assertEqual(sql("SELECT presence_pratique FROM session_apprenants"), 'deplace')
        liste = sql("SELECT string_agg(x, ',' ORDER BY x) FROM (SELECT unnest(extra_candidats) x FROM planning_pratique_config) s").split(',')
        self.assertEqual(liste, sorted([C, f'cma-extra:{C}', f'removed:{A}', f'removed:{B}', f'cma-removed:{A}', f'cma-removed:{B}']))
        self.assertEqual(sql("SELECT note_lettre_cma FROM planning_pratique_config"), 'Note conservee')
        self.assertEqual(sql("SELECT count(*)||'|'||string_agg(DISTINCT cible_examen,',') FROM pratique_deplacements"), '2|30 mars 2027')
    def test_02_reservation_bloque_tout_le_groupe_sans_ecriture(self):
        sql(f"INSERT INTO reservations_pratique(apprenant_id,date_choisie) VALUES ('{B}','2027-02-24')")
        with self.assertRaisesRegex(RuntimeError,'réservation pratique'): call()
        self.assertEqual(sql("SELECT count(*) FROM pratique_deplacements"), '0')
        self.assertEqual(sql("SELECT count(*) FROM apprenants WHERE resultat_examen_pratique IS NOT NULL"), '0')
        self.assertEqual(sql("SELECT extra_candidats FROM planning_pratique_config"), f'{{{A},cma-extra:{B},{C},cma-extra:{C}}}')
    def test_03_droits_et_journal_non_modifiable(self):
        with self.assertRaisesRegex(RuntimeError,'42501'): call(ids=(A,),uid=A,role='authenticated')
        with self.assertRaisesRegex(RuntimeError,'42501'): call(ids=(A,),role='anon')
        call(ids=(A,))
        for q in ('UPDATE pratique_deplacements SET cible_examen=\'autre\'','DELETE FROM pratique_deplacements'):
            with self.assertRaisesRegex(RuntimeError,'P0585'): sql(q)
    def test_04_rejeu_identique_sans_doublon_et_operation_detournee_refusee(self):
        call(ids=(A,)); self.assertTrue(call(ids=(A,))['rejeu'])
        self.assertEqual(sql("SELECT count(*) FROM pratique_deplacements"), '1')
        with self.assertRaisesRegex(RuntimeError,'autre report'): call(ids=(B,))
    def test_05_doublons_liste_vide_et_source_absente_refuses(self):
        for ids in ((),(A,A)):
            with self.assertRaisesRegex(RuntimeError,'P0586'): call(ids=ids)
        sql("DELETE FROM planning_pratique_config")
        with self.assertRaisesRegex(RuntimeError,'planning source introuvable'): call(ids=(A,))
        self.assertEqual(sql("SELECT count(*) FROM pratique_deplacements"), '0')
def main():
    subprocess.run(AS_USER + ['initdb','-D',DATA,'-A','trust','--no-locale','-E','UTF8','-U','lovable'],check=True,stdout=subprocess.DEVNULL,env=ENV)
    subprocess.run(AS_USER + ['pg_ctl','-D',DATA,'-l',TEMP+'/pg.log','-o',f'-k {TEMP} -p {PORT} -h ""','-w','start'],check=True,stdout=subprocess.DEVNULL,env=ENV)
    try:
        subprocess.run(AS_USER + ['createdb','-h',TEMP,'-p',PORT,'-U','lovable','t'],check=True,env=ENV)
        fichiers = [None, 'docs/sql-revue/2026-12-14-deplacement-pratique-session.sql', 'docs/sql-revue/2026-12-14-deplacement-pratique-index.sql']
        for fichier in fichiers:
            r = psql(['-q','-c',BASE]) if fichier is None else psql(['-q','-f',str(ROOT/fichier)])
            if r.returncode: raise SystemExit(r.stderr)
        if not unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(Contrat)).wasSuccessful(): raise SystemExit(1)
    finally:
        subprocess.run(AS_USER + ['pg_ctl','-D',DATA,'-m','immediate','stop'],stdout=subprocess.DEVNULL,env=ENV)
main()
