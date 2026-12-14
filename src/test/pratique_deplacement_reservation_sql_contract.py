"""Contrat jetable du report pratique groupé ; aucune donnée réelle."""
import json, os, pathlib, subprocess, tempfile, unittest
ROOT = pathlib.Path(__file__).resolve().parents[2]
TEMP = tempfile.mkdtemp(prefix='report-pratique-', dir='/tmp'); os.chown(TEMP, 1000, 1000)
DATA = TEMP + '/data'; PORT = '55475'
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
CREATE TABLE reservations_pratique (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), apprenant_id uuid UNIQUE, date_choisie date, type_formation text DEFAULT 'vtc', creneau text DEFAULT 'journee', created_at timestamptz DEFAULT now());
CREATE TABLE planning_pratique_config (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), exam_date text, date_pratique text, extra_candidats text[], planning_start_date date DEFAULT '2027-02-22', planning_end_date date DEFAULT '2027-03-05', extra_days text[], note_lettre_cma text, updated_at timestamptz DEFAULT now(), UNIQUE(exam_date,date_pratique));
GRANT SELECT ON user_roles TO authenticated;
CREATE FUNCTION enforce_reservations_pratique_capacity() RETURNS trigger LANGUAGE plpgsql AS $$ DECLARE n integer; BEGIN SELECT count(*) INTO n FROM public.reservations_pratique r WHERE date_choisie=NEW.date_choisie AND r.apprenant_id<>NEW.apprenant_id; IF n>=1 THEN RAISE EXCEPTION 'pleine'; END IF; RETURN NEW; END $$;
CREATE FUNCTION reconcilier_inscriptions_pratique() RETURNS integer LANGUAGE sql AS $$ SELECT count(*)::integer FROM public.reservations_pratique r $$;

"""
ADM = '99999999-9999-9999-9999-999999999999'
A = '11111111-1111-1111-1111-111111111111'
B = '22222222-2222-2222-2222-222222222222'
C = '33333333-3333-3333-3333-333333333333'
OP = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
def call(ids=(A,B), uid=ADM, role=None, op=OP, reservations=None, target='30 mars 2027'):
    values = ','.join(f"'{x}'" for x in ids)
    if reservations is None:
        reservations = json.loads(sql("SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'apprenant_id',apprenant_id,'date_choisie',date_choisie,'type_formation',type_formation,'creneau',creneau)),'[]') FROM reservations_pratique WHERE liberee_le IS NULL AND apprenant_id=ANY(ARRAY["+values+"]::uuid[])"))
    q=f"SELECT deplacer_candidats_pratique_v2('{op}',ARRAY[{values}]::uuid[],'26 janvier 2027','Du 22 fevrier au 5 mars 2027','{target}','{json.dumps(reservations)}'::jsonb)"
    return json.loads(sql(q,uid,role))
class Contrat(unittest.TestCase):
    def setUp(self):
        sql("TRUNCATE pratique_deplacements, reservations_pratique, session_apprenants, sessions, planning_pratique_config, apprenants, user_roles")
        sql(f"INSERT INTO user_roles VALUES ('{ADM}','admin'); INSERT INTO apprenants(id,nom,prenom,resultat_examen_pratique) VALUES ('{A}','DUPONT','Jean','oui'),('{B}','MARTIN','Lea','non'),('{C}','AUTRE','Inchange',NULL)")
        sql(f"INSERT INTO sessions(type_session) VALUES ('pratique_vtc'); INSERT INTO session_apprenants(apprenant_id,session_id,presence_pratique) SELECT '{A}',id,'present' FROM sessions")
        sql(f"INSERT INTO planning_pratique_config(exam_date,date_pratique,extra_candidats,note_lettre_cma) VALUES ('26 janvier 2027','Du 22 fevrier au 5 mars 2027',ARRAY['{A}','cma-extra:{B}','{C}'],'Note conservee')")
        sql(f"INSERT INTO reservations_pratique(apprenant_id,date_choisie) VALUES ('{A}','2027-02-24'),('{B}','2027-02-25')")
    def test_01_place_liberee_original_et_inscription_intacts(self):
        originals=sql("SELECT jsonb_agg(to_jsonb(r) ORDER BY id) FROM reservations_pratique r")
        fiches=sql("SELECT jsonb_agg(to_jsonb(a) ORDER BY id) FROM apprenants a")
        inscriptions=sql("SELECT jsonb_agg(to_jsonb(a) ORDER BY id) FROM session_apprenants a")
        self.assertEqual(call()['deplaces'],2)
        self.assertEqual(sql("SELECT count(*) FROM reservations_pratique_actives"),'0')
        saved=json.loads(sql("SELECT jsonb_agg(x ORDER BY x->>'id') FROM pratique_deplacements d CROSS JOIN LATERAL jsonb_array_elements(d.reservations_originales) x"))
        self.assertEqual(saved,json.loads(originals))
        self.assertEqual(sql("SELECT jsonb_agg(to_jsonb(a) ORDER BY id) FROM apprenants a"),fiches)
        self.assertEqual(sql("SELECT jsonb_agg(to_jsonb(a) ORDER BY id) FROM session_apprenants a"),inscriptions)
        self.assertEqual(sql("SELECT note_lettre_cma FROM planning_pratique_config"),'Note conservee')
    def test_02_reservation_perimee_refuse_groupe(self):
        with self.assertRaisesRegex(RuntimeError,'modifiée'): call(reservations=[])
        self.assertEqual(sql("SELECT count(*) FROM pratique_deplacements"),'0')
        self.assertEqual(sql("SELECT count(*) FROM reservations_pratique_actives"),'2')
    def test_03_hors_periode_refuse_sans_ecriture(self):
        sql(f"UPDATE reservations_pratique SET date_choisie='2027-05-03' WHERE apprenant_id='{B}'")
        with self.assertRaisesRegex(RuntimeError,'hors de la période'): call()
        self.assertEqual(sql("SELECT count(*) FROM pratique_deplacements"),'0')
    def test_04_rejeu_sans_doublon_et_detournement_refuse(self):
        call();self.assertTrue(call()['rejeu'])
        self.assertEqual(sql("SELECT count(*) FROM pratique_deplacements"),'2')
        with self.assertRaisesRegex(RuntimeError,'autre report'):call(ids=(B,))
    def test_05_droits_et_original_journal_immuables(self):
        with self.assertRaisesRegex(RuntimeError,'42501'): call(uid=A,role='authenticated')
        with self.assertRaisesRegex(RuntimeError,'42501'): call(role='anon')
        call()
        with self.assertRaisesRegex(RuntimeError,'P0585'):sql("UPDATE pratique_deplacements SET reservations_originales='[]'")
        with self.assertRaisesRegex(RuntimeError,'P0587'):sql("DELETE FROM reservations_pratique")
    def test_06_nouveau_choix_preserve_archive(self):
        call();saved=sql("SELECT jsonb_agg(reservations_originales ORDER BY id) FROM pratique_deplacements")
        sql(f"UPDATE reservations_pratique SET date_choisie='2027-04-30',liberee_le=NULL WHERE apprenant_id='{A}'")
        self.assertEqual(sql("SELECT count(*) FROM reservations_pratique_actives"),'1')
        self.assertEqual(sql("SELECT jsonb_agg(reservations_originales ORDER BY id) FROM pratique_deplacements"),saved)
    def test_07_destination_non_suivante_refusee(self):
        with self.assertRaisesRegex(RuntimeError,'session suivante'):call(target='25 mai 2027')
        self.assertEqual(sql("SELECT count(*) FROM pratique_deplacements"),'0')
    def test_10_calendrier_sql_identique_source_application(self):
        import re
        source=(ROOT/'src/lib/examDatesConfig.ts').read_text().split('export const ALL_DATES_EXAMEN_THEORIQUE:')[1].split('];')[0]
        dates=re.findall(r'date: "([^"]+)"',source)
        candidate=(ROOT/'docs/sql-revue/2026-12-14-deplacement-pratique-reservation.sql').read_text().split('-- Calendrier officiel')[1].split(') c(source,suivante)')[0]
        pairs=re.findall(r"\('([^']+)','([^']+)'\)",candidate)
        self.assertEqual(pairs,list(zip(dates,dates[1:])))
    def test_11_lecture_proprietaire_sans_elargissement(self):
        sql("GRANT SELECT ON reservations_pratique TO authenticated; ALTER TABLE reservations_pratique ENABLE ROW LEVEL SECURITY; CREATE POLICY owner ON reservations_pratique FOR SELECT TO authenticated USING(apprenant_id=auth.uid())")
        try:
            self.assertEqual(sql("SELECT count(*) FROM reservations_pratique_actives",A,'authenticated'),'1')
            call(); self.assertEqual(sql("SELECT count(*) FROM reservations_pratique_actives",A,'authenticated'),'0')
            self.assertEqual(sql("SELECT count(*) FROM reservations_pratique",A,'authenticated'),'1')
            self.assertEqual(sql("SELECT count(*) FROM pratique_deplacements",A,'authenticated'),'0')
        finally:sql("DROP POLICY owner ON reservations_pratique; ALTER TABLE reservations_pratique DISABLE ROW LEVEL SECURITY")
    def test_09_sauvegarde_perimee_ne_reintroduit_pas_candidat(self):
        call();before=sql("SELECT extra_candidats FROM planning_pratique_config")
        with self.assertRaisesRegex(RuntimeError,'sauvegarde périmée'):sql("UPDATE planning_pratique_config SET extra_candidats='{}'")
        self.assertEqual(sql("SELECT extra_candidats FROM planning_pratique_config"),before)
    def test_08_capacite_et_reconciliation_utilisent_actifs(self):
        sql("CREATE TRIGGER test_cap BEFORE INSERT ON reservations_pratique FOR EACH ROW EXECUTE FUNCTION enforce_reservations_pratique_capacity()")
        try:
            with self.assertRaisesRegex(RuntimeError,'pleine'):sql(f"INSERT INTO reservations_pratique(apprenant_id,date_choisie) VALUES ('{C}','2027-02-24')")
            call(); self.assertEqual(sql("SELECT reconcilier_inscriptions_pratique()"),'0')
            sql(f"INSERT INTO reservations_pratique(apprenant_id,date_choisie) VALUES ('{C}','2027-02-24')")
            self.assertEqual(sql("SELECT reconcilier_inscriptions_pratique()"),'1')
        finally:sql("DROP TRIGGER test_cap ON reservations_pratique")
def main():
    subprocess.run(AS_USER + ['initdb','-D',DATA,'-A','trust','--no-locale','-E','UTF8','-U','lovable'],check=True,stdout=subprocess.DEVNULL,env=ENV)
    subprocess.run(AS_USER + ['pg_ctl','-D',DATA,'-l',TEMP+'/pg.log','-o',f'-k {TEMP} -p {PORT} -h ""','-w','start'],check=True,stdout=subprocess.DEVNULL,env=ENV)
    try:
        subprocess.run(AS_USER + ['createdb','-h',TEMP,'-p',PORT,'-U','lovable','t'],check=True,env=ENV)
        fichiers = [None, 'docs/sql-revue/2026-12-14-deplacement-pratique-session.sql', 'docs/sql-revue/2026-12-14-deplacement-pratique-index.sql', 'docs/sql-revue/2026-12-14-deplacement-pratique-reservation.sql', 'docs/sql-revue/2026-12-14-deplacement-pratique-sauvegarde.sql']
        for fichier in fichiers:
            r = psql(['-q','-c',BASE]) if fichier is None else psql(['-q','-f',str(ROOT/fichier)])
            if r.returncode: raise SystemExit(r.stderr)
        if not unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(Contrat)).wasSuccessful(): raise SystemExit(1)
    finally:
        subprocess.run(AS_USER + ['pg_ctl','-D',DATA,'-m','immediate','stop'],stdout=subprocess.DEVNULL,env=ENV)
main()
