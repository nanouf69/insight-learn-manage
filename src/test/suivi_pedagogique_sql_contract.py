"""Contrat SQL jetable (aucune donnée réelle) : suivi pédagogique et résolution (0363–0365)."""
import json, os, pathlib, subprocess, tempfile, unittest
ROOT = pathlib.Path(__file__).resolve().parents[2]
TEMP = tempfile.mkdtemp(prefix='suivi-sql-', dir='/tmp'); os.chown(TEMP, 1000, 1000)
DATA = TEMP + '/data'; PORT = '55473'
AS_USER = ['setpriv', '--reuid=1000', '--regid=1000', '--clear-groups']
ENV = {k: v for k, v in os.environ.items() if not k.startswith('PG')}
def psql(args, **kw): return subprocess.run(AS_USER + ['psql', '-h', TEMP, '-p', PORT, '-U', 'lovable', '-d', 't', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose'] + args, capture_output=True, text=True, env=ENV, **kw)
def sql(q, uid=None):
    r = psql(['-qAt', '-c', (f"SET t.uid = '{uid}';" if uid else "SET t.uid = '';") + q])
    if r.returncode: raise RuntimeError(r.stderr.strip())
    return r.stdout.strip()
BASE = """
CREATE SCHEMA auth; CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('t.uid', true), '')::uuid $$;
CREATE TYPE app_role AS ENUM ('admin','moderator','user');
CREATE TABLE user_roles (user_id uuid, role app_role);
CREATE FUNCTION has_role(_u uuid, _r app_role) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id=_u AND role=_r) $$;
CREATE TABLE profiles (user_id uuid, full_name text, email text);
CREATE TABLE apprenants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), auth_user_id uuid, nom text, prenom text, deleted_at timestamptz);
CREATE TABLE comptes_test (apprenant_id uuid);
CREATE FUNCTION est_compte_test(_apprenant_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT EXISTS (SELECT 1 FROM comptes_test c WHERE c.apprenant_id=_apprenant_id) $$;
CREATE TABLE reponses_apprenants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), apprenant_id uuid, exercice_id text, reponses jsonb DEFAULT '{}', status text, submitted_at timestamptz, tentative int DEFAULT 1, bonnes_reponses int, total_questions int, UNIQUE (apprenant_id, exercice_id));
CREATE TABLE reponses_apprenants_historique (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), apprenant_id uuid, exercice_id text, status text DEFAULT 'submitted', submitted_at timestamptz, tentative int, bonnes_reponses int, total_questions int);
CREATE TABLE quiz_instantanes_ouverture (apprenant_id uuid, exercice_id text, generation int, question_ids text[], corriges jsonb);
GRANT SELECT ON apprenants, user_roles TO authenticated;
CREATE TABLE apprenant_questions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), apprenant_id uuid, question text, created_at timestamptz DEFAULT now());
"""
U1, U2, ADM = '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', '99999999-9999-9999-9999-999999999999'
EXO = 'module_2_exo_1'
def eleve(uid, nom='FICTIF'): return sql(f"INSERT INTO apprenants(auth_user_id,nom,prenom) VALUES ('{uid}','{nom}','Test') RETURNING id").splitlines()[0]
def quiz(a, b, t, quand="now()", tentative=1, exo=EXO, rep='{}'):
    sql(f"INSERT INTO reponses_apprenants(apprenant_id,exercice_id,status,submitted_at,tentative,bonnes_reponses,total_questions,reponses) VALUES ('{a}','{exo}','submitted',{quand},{tentative},{b},{t},'{rep}'::jsonb)")
def archive(a, b, t, quand, tentative, exo=EXO):
    sql(f"INSERT INTO reponses_apprenants_historique(apprenant_id,exercice_id,submitted_at,tentative,bonnes_reponses,total_questions) VALUES ('{a}','{exo}',{quand},{tentative},{b},{t})")
def messages(a, uid): return json.loads(sql(f"SELECT suivi_pedagogique_mes_messages('{a}')", uid))
def reprise(a, c, f, uid=U1, exo=EXO): return json.loads(sql(f"SELECT suivi_pedagogique_reprise_terminee('{a}','{exo}',{c},{f})", uid))
def n(type_): return sql(f"SELECT count(*) FROM suivi_pedagogique_evenements WHERE type='{type_}'")

class Contrat(unittest.TestCase):
    def setUp(self):
        sql("ALTER TABLE suivi_pedagogique_evenements DISABLE TRIGGER ALL; TRUNCATE suivi_pedagogique_evenements, reponses_apprenants, reponses_apprenants_historique, quiz_instantanes_ouverture, apprenant_questions, comptes_test, user_roles, profiles; DELETE FROM apprenants; ALTER TABLE suivi_pedagogique_evenements ENABLE TRIGGER ALL")
        sql(f"INSERT INTO user_roles VALUES ('{ADM}','admin'); INSERT INTO profiles VALUES ('{ADM}','Formateur Fictif','admin@example.invalid')")
    def test_01_un_seul_echec_aucun_message(self):
        a = eleve(U1); quiz(a, 6, 20)
        self.assertEqual(messages(a, U1), []); self.assertEqual(n('message_auto'), '0')
    def test_02_reprise_encore_sous_80_deuxieme_echec_message_automatique_unique(self):
        a = eleve(U1); quiz(a, 6, 20)
        r = reprise(a, 5, 14); self.assertEqual((r['enregistre'], r['corrigees'], r['fausses'], r['source']), (True, 5, 14, 'ecran_eleve'))
        m = messages(a, U1); self.assertEqual(len(m), 1)
        self.assertEqual((m[0]['bonnes'], m[0]['total'], m[0]['corrigees'], m[0]['fausses'], m[0]['nb_echecs'], m[0]['module_id']), (11, 20, 5, 14, 2, 2))
        reprise(a, 5, 14); messages(a, U1)
        self.assertEqual((n('reprise'), n('message_auto')), ('1', '1'))
        self.assertEqual(sql("SELECT automatique FROM suivi_pedagogique_evenements WHERE type='message_auto'"), 't')
    def test_03_reprise_reussie_12_sur_14_pas_d_echec(self):
        a = eleve(U1); quiz(a, 6, 20); reprise(a, 12, 14)
        self.assertEqual(messages(a, U1), [])
        self.assertEqual(sql("SELECT corrigees||'/'||fausses||' '||bonnes||'/'||total FROM suivi_pedagogique_evenements"), '12/14 18/20')
    def test_04_deux_quiz_valides_en_echec_message_puis_disparait_apres_reussite(self):
        a = eleve(U1); archive(a, 2, 10, "now() - interval '1 hour'", 1); quiz(a, 3, 10, tentative=2)
        self.assertEqual(len(messages(a, U1)), 1)
        sql("UPDATE reponses_apprenants SET tentative=3, bonnes_reponses=9, submitted_at=now() + interval '1 second'"); archive(a, 3, 10, "now()", 2)
        self.assertEqual(messages(a, U1), []); self.assertEqual(n('message_auto'), '1')
    def test_05_echecs_anterieurs_a_l_activation_jamais_de_message_retroactif(self):
        a = eleve(U1); archive(a, 2, 10, "'2026-11-01'", 1); quiz(a, 3, 10, quand="'2026-12-01'", tentative=2)
        self.assertEqual(messages(a, U1), []); self.assertEqual(n('message_auto'), '0')
    def test_06_exercices_differents_pas_d_alerte(self):
        a = eleve(U1); quiz(a, 1, 10); quiz(a, 1, 10, exo='module_2_exo_2')
        self.assertEqual(messages(a, U1), [])
        self.assertEqual(sql("SELECT count(*) FROM suivi_pedagogique_semaine(now() - interval '7 days')", ADM), '0')
    def test_07_acces_reserves(self):
        a = eleve(U1); eleve(U2, 'AUTRE'); quiz(a, 6, 20)
        with self.assertRaisesRegex(RuntimeError, '42501'): reprise(a, 5, 14, uid=U2)
        with self.assertRaisesRegex(RuntimeError, '42501'): messages(a, U2)
        with self.assertRaisesRegex(RuntimeError, '42501'): sql("SELECT * FROM suivi_pedagogique_semaine(now())", U1)
        with self.assertRaisesRegex(RuntimeError, '42501'): sql("SELECT suivi_pedagogique_marquer_vu('[{}]'::jsonb)", U1)
        self.assertEqual(messages(a, ADM), []); self.assertEqual(n('reprise'), '0')
    def test_08_decompte_invalide_ou_quiz_non_valide_rien_enregistre(self):
        a = eleve(U1)
        self.assertFalse(reprise(a, 1, 2)['enregistre'])
        quiz(a, 6, 20)
        for c, f in ((3, 2), (-1, 2), (0, 0), (1, 21)): self.assertFalse(reprise(a, c, f)['enregistre'])
        self.assertFalse(reprise(a, 1, 2, exo='EB1__A')['enregistre']); self.assertEqual(n('reprise'), '0')
    def test_09_corrige_fige_serveur_remplace_le_decompte_de_l_ecran(self):
        a = eleve(U1)
        quiz(a, 1, 4, rep='{"1-a":["A"],"1-b":["B"],"1-c":["B"],"1-d":["B"]}')
        sql(f"""INSERT INTO quiz_instantanes_ouverture VALUES ('{a}','{EXO}',1,ARRAY['a','b','c','d'],'{{"a":["A"],"b":["A"],"c":["A"],"d":["A","C"]}}'::jsonb)""")
        sql(f"""INSERT INTO reponses_apprenants(apprenant_id,exercice_id,status,reponses) VALUES ('{a}','module_2_revision_exo_1','in_progress','{{"1-b":["A"],"1-c":["B"],"1-d":["C","A"]}}'::jsonb)""")
        r = reprise(a, 3, 3)
        self.assertEqual((r['corrigees'], r['fausses'], r['source']), (2, 3, 'corrige_fige_serveur'))
    def test_10_tableau_de_bord_vu_traite_date_et_nom(self):
        a = eleve(U1); quiz(a, 6, 20); reprise(a, 5, 14)
        sql(f"INSERT INTO apprenant_questions(apprenant_id,question,created_at) VALUES ('{a}','Question fictive', now() + interval '1 second')")
        t = eleve(U2, 'TECHNIQUE'); sql(f"INSERT INTO comptes_test VALUES ('{t}')"); quiz(t, 6, 20); reprise(t, 1, 14, uid=U2)
        l = sql("SELECT nom, exercice_id, ref, bonnes||'/'||total, nb_echecs, message_auto_le IS NOT NULL, nb_questions, derniere_question, traite_le IS NULL FROM suivi_pedagogique_semaine(now() - interval '7 days')", ADM).split('\n')
        self.assertEqual(len(l), 1)
        c = l[0].split('|'); self.assertEqual((c[0], c[1], c[3], c[4], c[5], c[6], c[7], c[8]), ('FICTIF', EXO, '11/20', '2', 't', '1', 'Question fictive', 't'))
        items = json.dumps([{'apprenant_id': a, 'exercice_id': EXO, 'ref': c[2]}, {'apprenant_id': a, 'exercice_id': EXO, 'ref': 'tentative:99'}])
        self.assertEqual(sql(f"SELECT suivi_pedagogique_marquer_vu('{items}'::jsonb)", ADM), '1')
        self.assertEqual(sql(f"SELECT suivi_pedagogique_marquer_vu('{items}'::jsonb)", ADM), '0')
        self.assertEqual(sql("SELECT traite_par||'|'||(traite_le IS NOT NULL) FROM suivi_pedagogique_semaine(now() - interval '7 days')", ADM), 'Formateur Fictif|true')
    def test_11_registre_en_ajout_seul_et_donnees_eleve_intactes(self):
        a = eleve(U1); quiz(a, 6, 20); avant = sql("SELECT md5(string_agg(r::text, '')) FROM reponses_apprenants r")
        reprise(a, 5, 14); messages(a, U1)
        self.assertEqual(sql("SELECT md5(string_agg(r::text, '')) FROM reponses_apprenants r"), avant)
        for q in ("UPDATE suivi_pedagogique_evenements SET bonnes = 20", "DELETE FROM suivi_pedagogique_evenements"):
            with self.assertRaisesRegex(RuntimeError, 'P0583'): sql(q)
    def test_12_droits_fonctions_internes_fermees_et_lecture_propre(self):
        a = eleve(U1); b = eleve(U2, 'AUTRE'); quiz(a, 6, 20); reprise(a, 5, 14); quiz(b, 6, 20); reprise(b, 5, 14, uid=U2)
        with self.assertRaisesRegex(RuntimeError, '42501'): sql(f"SET ROLE authenticated; SELECT suivi_pedagogique_generer('{a}')", U1)
        with self.assertRaisesRegex(RuntimeError, '42501'): sql("SET ROLE authenticated; SELECT * FROM suivi_pedagogique_resultats(NULL)", U1)
        with self.assertRaisesRegex(RuntimeError, '42501'): sql(f"SET ROLE authenticated; INSERT INTO suivi_pedagogique_evenements(apprenant_id,exercice_id,module_id,type,echec_ref) VALUES ('{a}','{EXO}',2,'vu_traite','x')", U1)
        self.assertEqual(sql("SET ROLE authenticated; SELECT count(DISTINCT apprenant_id) FROM suivi_pedagogique_evenements", U1), '1')
        self.assertEqual(sql("SET ROLE authenticated; SELECT count(DISTINCT apprenant_id) FROM suivi_pedagogique_evenements", ADM), '2')

    def test_13_resolution_exactement_80_historique_et_reponses_intacts(self):
        a = eleve(U1); quiz(a, 6, 20); reprise(a, 5, 14); messages(a, U1)
        avant = sql("SELECT md5(string_agg(r::text, '')) FROM reponses_apprenants r")
        reprise(a, 10, 14)
        q = "SELECT resolu_automatiquement, resolution_bonnes, resolution_total, resolution_corrigees, resolution_fausses, traite_le IS NULL, resolu_le IS NOT NULL FROM suivi_pedagogique_semaine_v2(now() - interval '7 days')"
        self.assertEqual(sql(q, ADM), 't|16|20|10|14|t|t')
        self.assertEqual(n('message_auto'), '1'); self.assertEqual(n('vu_traite'), '0')
        self.assertEqual(n('reprise'), '2')
        self.assertEqual(sql("SELECT md5(string_agg(r::text, '')) FROM reponses_apprenants r"), avant)
        self.assertEqual(sql(q, ADM), 't|16|20|10|14|t|t')

    def test_14_reprise_sous_80_ou_absente_reste_a_traiter(self):
        a = eleve(U1); quiz(a, 6, 20); reprise(a, 9, 14)
        self.assertEqual(sql("SELECT resolu_automatiquement, resolution_ref IS NULL FROM suivi_pedagogique_semaine_v2(now() - interval '7 days')", ADM), 'f|t')
        b = eleve(U2); archive(b, 1, 10, "now() - interval '1 hour'", 1); quiz(b, 2, 10, tentative=2)
        self.assertEqual(sql("SELECT count(*) FROM suivi_pedagogique_semaine_v2(now() - interval '7 days') WHERE NOT resolu_automatiquement AND traite_le IS NULL", ADM), '2')

    def test_15_reussite_autre_exercice_ne_resout_pas_et_acces_admin_seul(self):
        a = eleve(U1); quiz(a, 6, 20); reprise(a, 5, 14)
        quiz(a, 6, 20, exo='module_2_exo_2'); reprise(a, 14, 14, exo='module_2_exo_2')
        self.assertEqual(sql("SELECT resolu_automatiquement FROM suivi_pedagogique_semaine_v2(now() - interval '7 days')", ADM), 'f')
        with self.assertRaisesRegex(RuntimeError, '42501'): sql("SELECT * FROM suivi_pedagogique_semaine_v2(now())", U1)
        with self.assertRaisesRegex(RuntimeError, '42501'): sql("SET ROLE anon; SELECT * FROM suivi_pedagogique_semaine_v2(now())")

    def test_16_nouvel_echec_apres_resolution_reste_a_traiter(self):
        a = eleve(U1); quiz(a, 6, 20); reprise(a, 5, 14); reprise(a, 10, 14); reprise(a, 9, 14)
        self.assertEqual(sql("SELECT count(*) FILTER (WHERE resolu_automatiquement), count(*) FILTER (WHERE NOT resolu_automatiquement) FROM suivi_pedagogique_semaine_v2(now() - interval '7 days')", ADM), '1|1')

def main():
    subprocess.run(AS_USER + ['initdb', '-D', DATA, '-A', 'trust', '--no-locale', '-E', 'UTF8', '-U', 'lovable'], check=True, stdout=subprocess.DEVNULL, env=ENV)
    subprocess.run(AS_USER + ['pg_ctl', '-D', DATA, '-l', TEMP + '/pg.log', '-o', f'-k {TEMP} -p {PORT} -h ""', '-w', 'start'], check=True, stdout=subprocess.DEVNULL, env=ENV)
    try:
        subprocess.run(AS_USER + ['createdb', '-h', TEMP, '-p', PORT, '-U', 'lovable', 't'], check=True, env=ENV)
        r = psql(['-q', '-c', BASE])
        if r.returncode: raise SystemExit(r.stderr)
        r = psql(['-q', '-f', str(ROOT / 'drizzle/migrations/0363_suivi_pedagogique_exercice_prerequis_non_bloquant.sql')])
        if r.returncode: raise SystemExit('0363: ' + r.stderr)
        r = psql(['-q', '-f', str(ROOT / 'drizzle/migrations/0364_suivi_pedagogique_lecture_unique.sql')])
        if r.returncode: raise SystemExit('0364: ' + r.stderr)
        r = psql(['-q', '-f', str(ROOT / 'drizzle/migrations/0365_suivi_pedagogique_resolution_automatique.sql')])
        if r.returncode: raise SystemExit('0365: ' + r.stderr)
        if not unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(Contrat)).wasSuccessful(): raise SystemExit(1)
    finally:
        subprocess.run(AS_USER + ['pg_ctl', '-D', DATA, '-m', 'immediate', 'stop'], stdout=subprocess.DEVNULL, env=ENV)
main()
