"""Contrat SQL jetable (aucune donnée réelle) : parcours, signatures et protections cours (0329, 0344–0348, 0353)."""
import glob, json, os, pathlib, subprocess, tempfile, unittest, threading
ROOT = pathlib.Path(__file__).resolve().parents[2]
TEMP = tempfile.mkdtemp(prefix='prq-sql-', dir='/tmp'); os.chown(TEMP, 1000, 1000)
DATA = TEMP + '/data'; PORT = '55461'
AS_USER = ['setpriv', '--reuid=1000', '--regid=1000', '--clear-groups']
ENV = {k: v for k, v in os.environ.items() if not k.startswith('PG')}
def sql(q, uid=None):
    pre = f"SET t.uid = '{uid}';" if uid else "SET t.uid = '';"
    r = subprocess.run(AS_USER + ['psql', '-h', TEMP, '-p', PORT, '-U', 'lovable', '-d', 't', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose', '-qAt', '-c', pre + q], capture_output=True, text=True, env=ENV)
    if r.returncode: raise RuntimeError(r.stderr.strip())
    return r.stdout.strip()
SIG = 'data:image/png;base64,iVBORw0KGgo='
JPEG = 'data:image/jpeg;base64,/9j/4AAQSkZJRg=='
BASE = """
CREATE SCHEMA auth; CREATE SCHEMA extensions; CREATE EXTENSION pgcrypto SCHEMA extensions; CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('t.uid', true), '')::uuid $$;
CREATE TYPE app_role AS ENUM ('admin','moderator','user');
CREATE TABLE user_roles (user_id uuid, role app_role);
CREATE FUNCTION has_role(_u uuid, _r app_role) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id=_u AND role=_r) $$;
CREATE TABLE apprenants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), auth_user_id uuid, email text, nom text, prenom text, type_apprenant text, formation_choisie text, deleted_at timestamptz, created_at timestamptz DEFAULT now());
CREATE TABLE apprenant_documents_completes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), apprenant_id uuid, type_document text, titre text, completed_at timestamptz, donnees jsonb, updated_at timestamptz DEFAULT now(), UNIQUE (apprenant_id, type_document));
CREATE TABLE module_editor_state (module_id int PRIMARY KEY, module_data jsonb);
INSERT INTO module_editor_state VALUES (2, '{"fictif":true}');
CREATE TABLE reponses_apprenants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), apprenant_id uuid, user_id uuid, exercice_id text, exercice_type text, reponses jsonb, score numeric, bonnes_reponses int, total_questions int, completed boolean, status text, submitted_at timestamptz, updated_at timestamptz, tentative int DEFAULT 1, created_at timestamptz DEFAULT now(), UNIQUE(apprenant_id,exercice_id));
CREATE TABLE quiz_instantane_exercices (module_id int, exercice_id int, active_le timestamptz, actif boolean);
CREATE TABLE quiz_instantanes_ouverture (apprenant_id uuid, exercice_id text, generation int, question_ids text[], corriges jsonb);
CREATE FUNCTION reponse_enregistree(v jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$ SELECT true $$;
CREATE TABLE apprenant_module_completion (apprenant_id uuid, module_id int);
CREATE TABLE apprenant_quiz_results (apprenant_id uuid, quiz_id text);
CREATE TABLE apprenant_module_activites (apprenant_id uuid, action_type text);
CREATE TABLE apprenant_question_temps (apprenant_id uuid, secondes int);
CREATE TABLE answer_state (apprenant_id uuid, reponse jsonb);
CREATE TABLE exam_attempts_v2 (apprenant_id uuid, quiz_id text);
CREATE TABLE exam_subject_retakes (apprenant_id uuid, matiere_id text);
CREATE TABLE apprenant_examen_timers (apprenant_id uuid, timer int);
CREATE TABLE qrc_instances (apprenant_id uuid, question_id text);
CREATE TABLE qrc_instances_v2 (apprenant_id uuid, question_id text);
GRANT SELECT ON module_editor_state TO authenticated;
ALTER TABLE module_editor_state ENABLE ROW LEVEL SECURITY;
"""
U1, U2, ADM = '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', '99999999-9999-9999-9999-999999999999'
def doc(a, t, d): sql(f"INSERT INTO apprenant_documents_completes(apprenant_id,type_document,donnees) VALUES ('{a}','{t}','{d}'::jsonb)")
def nouveau(uid, type_, formation='', email='fictif@example.invalid', nom='FICTIF', prenom='Test'):
    return sql(f"INSERT INTO apprenants(auth_user_id,email,nom,prenom,type_apprenant,formation_choisie) VALUES ('{uid}','{email}','{nom}','{prenom}','{type_}','{formation}') RETURNING id").splitlines()[0]
def attest(a):
    sql(f"SELECT prerequis_attester_signature(id, signature_document_extraite(donnees), 300, 100) FROM apprenant_documents_completes WHERE apprenant_id='{a}'")
def etat(a, uid): return sql(f"SELECT prerequis_administratifs_etat('{a}')", uid)
def completer(a):
    for t, d in COMPLETS.items(): doc(a, t, d)
    attest(a)
def bienvenue(coche=True):
    return '{"signature":"%s","instantane_validation":{"signature":{"presente":true},"cases":[{"cle":"etape_3_departement","coche":false},{"cle":"b2_vierge","coche":%s},{"cle":"obligation_modules_elearning","coche":true}]}}' % (SIG, 'true' if coche else 'false')
COMPLETS = {'test-competences': '{"_status":"completed","signature":"data:image/png;base64,iVBORw0KGdA"}', 'analyse-besoin': '{"_status":"completed","signature":"data:image/png;base64,iVBORw0KGdB"}',
            'projet-professionnel': '{"_status":"completed","signature":"data:image/png;base64,iVBORw0KGdC"}', 'cgv-ri-acceptation': '{"cgv_accepted":true,"ri_accepted":true,"signature_stagiaire":"data:image/png;base64,iVBORw0KGdD"}'}
def signatureDe(t):
    d = json.loads(COMPLETS[t]); return d.get('signature') or d.get('signature_stagiaire')
TABLES = ['apprenant_module_completion','apprenant_quiz_results','reponses_apprenants','apprenant_module_activites','apprenant_question_temps','answer_state','exam_attempts_v2','exam_subject_retakes','apprenant_examen_timers','qrc_instances','qrc_instances_v2']

class Contrat(unittest.TestCase):
    def setUp(self):
        sql("TRUNCATE apprenants, apprenant_documents_completes, user_roles, prerequis_signatures_verifiees, reponses_apprenants, apprenant_module_completion, apprenant_quiz_results, apprenant_module_activites, apprenant_question_temps, answer_state, exam_attempts_v2, exam_subject_retakes, apprenant_examen_timers, qrc_instances, qrc_instances_v2; UPDATE parcours_prerequis_config SET actif=false")
    def test_01_existants_et_inactif_sans_version(self):
        a = nouveau(U1, 'vtc-e')
        self.assertEqual(sql(f"SELECT coalesce(parcours_version,'NULL') FROM apprenants WHERE id='{a}'"), 'NULL')
        self.assertIn('"concerne": false', etat(a, U1))
    def test_02_version_attribuee_a_la_creation_seulement_et_immuable(self):
        avant = nouveau(U1, 'vtc')
        sql("UPDATE parcours_prerequis_config SET actif=true")
        apres = nouveau(U2, 'vtc')
        self.assertEqual(sql(f"SELECT coalesce(parcours_version,'NULL') FROM apprenants WHERE id='{avant}'"), 'NULL')
        self.assertEqual(sql(f"SELECT parcours_version FROM apprenants WHERE id='{apres}'"), 'prerequis_admin_2026_12')
        for q in (f"UPDATE apprenants SET parcours_version='x' WHERE id='{avant}'", f"UPDATE apprenants SET parcours_version=NULL WHERE id='{apres}'"):
            with self.assertRaisesRegex(RuntimeError, 'ne peut pas'): sql(q)
        forcee = sql(f"INSERT INTO apprenants(type_apprenant, parcours_version) VALUES ('vtc','pirate') RETURNING parcours_version").splitlines()[0]
        self.assertEqual(forcee, 'prerequis_admin_2026_12')
    def test_03_presentiel_4_documents_partiel_puis_complet(self):
        sql("UPDATE parcours_prerequis_config SET actif=true"); a = nouveau(U1, 'taxi')
        e = etat(a, U1); self.assertIn('"debloque": false', e); self.assertNotIn('dossier-bienvenue', e)
        for t, d in COMPLETS.items():
            self.assertIn('"debloque": false', etat(a, U1)); doc(a, t, d)
        self.assertIn('"debloque": false', etat(a, U1))
        attest(a); self.assertIn('"debloque": true', etat(a, U1))
    def test_04_elearning_5_avec_bienvenue_toutes_cases(self):
        sql("UPDATE parcours_prerequis_config SET actif=true"); a = nouveau(U1, 'TAXI', 'Formation TAXI E-learning')
        for t, d in COMPLETS.items(): doc(a, t, d)
        self.assertIn('"debloque": false', etat(a, U1))
        doc(a, 'dossier-bienvenue', bienvenue(coche=False)); self.assertIn('"debloque": false', etat(a, U1))
        sql(f"UPDATE apprenant_documents_completes SET donnees='{bienvenue()}'::jsonb WHERE apprenant_id='{a}' AND type_document='dossier-bienvenue'")
        attest(a); self.assertIn('"debloque": true', etat(a, U1))
    def test_05_documents_invalides_non_reconnus(self):
        sql("UPDATE parcours_prerequis_config SET actif=true"); a = nouveau(U1, 'vtc')
        doc(a, 'test-competences', '{"_status":"draft","signature":"%s"}' % SIG)
        doc(a, 'analyse-besoin', '{"_status":"completed"}')
        doc(a, 'cgv-ri-acceptation', '{"cgv_accepted":true,"ri_accepted":false,"signature_stagiaire":"%s"}' % SIG)
        self.assertEqual(etat(a, U1).count('"complet": false'), 4)
    def test_06_reconnaissance_par_email_meme_identite_sans_copie(self):
        ancien = nouveau(U2, 'vtc', email='Fictif@Example.invalid', nom='Fictîf', prenom='test')
        completer(ancien)
        sql("UPDATE parcours_prerequis_config SET actif=true"); a = nouveau(U1, 'vtc')
        self.assertIn('"debloque": true', etat(a, U1)); self.assertIn('"autre_fiche": true', etat(a, U1))
        self.assertEqual(sql(f"SELECT count(*) FROM apprenant_documents_completes WHERE apprenant_id='{a}'"), '0')
        homonyme = nouveau(U2, 'vtc', email='fictif@example.invalid', nom='AUTRE', prenom='Personne')
        self.assertIn('"debloque": false', etat(homonyme, U2))
    def test_07_acces_reserve_au_titulaire_et_admin(self):
        sql("UPDATE parcours_prerequis_config SET actif=true"); a = nouveau(U1, 'vtc')
        with self.assertRaisesRegex(RuntimeError, 'Non autorisé'): etat(a, U2)
        sql(f"INSERT INTO user_roles VALUES ('{ADM}','admin')"); self.assertIn('"concerne": true', etat(a, ADM))
    def test_08_fc_et_modalite_inconnue_non_concernes(self):
        sql("UPDATE parcours_prerequis_config SET actif=true")
        for t, f in (('continue-vtc', 'FC VTC'), ('', ''), ('anglais', 'anglais-45h'), ('pa-taxi', 'passage-pratique')):
            a = nouveau(U1, t, f); self.assertIn('"concerne": false', etat(a, U1)); self.assertEqual(sql(f"SELECT prerequis_cours_autorise('{a}')", U1), 't')
        for t, m in (('vtc', 'presentiel'), ('ta', 'presentiel'), ('va', 'presentiel'), ('va-e', 'elearning'), ('ta-e', 'elearning'), ('taxi-e', 'elearning')):
            self.assertEqual(sql(f"SELECT parcours_modalite('{t}', '')"), m)
    def test_09_concurrence_creations_simultanees(self):
        sql("UPDATE parcours_prerequis_config SET actif=true"); ids = []
        ths = [threading.Thread(target=lambda: ids.append(nouveau(U1, 'vtc'))) for _ in range(8)]
        [t.start() for t in ths]; [t.join() for t in ths]
        self.assertEqual(sql("SELECT count(*) FROM apprenants WHERE parcours_version='prerequis_admin_2026_12'"), '8')
    def test_10_signature_obligatoire_et_signature_seule(self):
        sql("UPDATE parcours_prerequis_config SET actif=true"); a = nouveau(U1, 'vtc')
        doc(a, 'test-competences', '{"_status":"completed","signature":"Non signé"}')
        doc(a, 'analyse-besoin', '{"_status":"completed","signature":""}')
        doc(a, 'projet-professionnel', '{"_status":"completed","reponse":"rempli par e-mail"}')
        doc(a, 'cgv-ri-acceptation', '{"cgv_accepted":true,"ri_accepted":true}')
        attest(a); e = etat(a, U1)
        self.assertEqual(e.count('"a_signer": true'), 4); self.assertEqual(e.count('"complet": true'), 0); self.assertIn('"debloque": false', e)
        self.assertEqual(sql("SELECT count(*) FROM prerequis_signatures_verifiees"), '0')
        for t in COMPLETS: self.assertIn('"signe"', sql(f"SELECT prerequis_signer_document('{a}', '{t}', '{signatureDe(t)}', 300, 100)"))
        self.assertIn('"debloque": true', etat(a, U1))
        self.assertEqual(sql(f"SELECT donnees->>'reponse' FROM apprenant_documents_completes WHERE apprenant_id='{a}' AND type_document='projet-professionnel'"), 'rempli par e-mail')
        self.assertEqual(sql(f"SELECT count(*) FROM apprenant_documents_completes WHERE apprenant_id='{a}'"), '4')
        self.assertIn('deja_signe', sql(f"SELECT prerequis_signer_document('{a}', 'test-competences', '{SIG}', 300, 100)"))
    def test_11_signature_modifiee_apres_verification_et_gardes(self):
        sql("UPDATE parcours_prerequis_config SET actif=true"); a = nouveau(U1, 'vtc'); completer(a)
        self.assertIn('"debloque": true', etat(a, U1))
        sql(f"UPDATE apprenant_documents_completes SET donnees = donnees || '{{\"signature\":\"data:image/png;base64,AAAA\"}}'::jsonb WHERE apprenant_id='{a}' AND type_document='test-competences'")
        self.assertIn('"debloque": false', etat(a, U1))
        with self.assertRaisesRegex(RuntimeError, 'non modifiable'): sql("DELETE FROM prerequis_signatures_verifiees")
        with self.assertRaisesRegex(RuntimeError, 'formulaire'): sql(f"SELECT prerequis_signer_document('{a}', 'dossier-bienvenue', '{SIG}', 300, 100)")
        with self.assertRaisesRegex(RuntimeError, 'remplir'): sql(f"SELECT prerequis_signer_document('{nouveau(U2, 'vtc', email='autre@example.invalid')}', 'analyse-besoin', '{SIG}', 300, 100)")
        sql("UPDATE parcours_prerequis_config SET actif=false"); ancien = nouveau(U2, 'vtc')
        doc(ancien, 'analyse-besoin', '{"_status":"completed"}')
        with self.assertRaisesRegex(RuntimeError, 'non concerné'): sql(f"SELECT prerequis_signer_document('{ancien}', 'analyse-besoin', '{SIG}', 300, 100)")
        self.assertEqual(sql(f"SELECT donnees::text FROM apprenant_documents_completes WHERE apprenant_id='{ancien}'"), '{"_status": "completed"}')
    def test_12_autre_fiche_non_signee_copie_signee_original_intact(self):
        ancien = nouveau(U2, 'vtc'); doc(ancien, 'analyse-besoin', '{"_status":"completed","reponse":"x"}')
        sql("UPDATE parcours_prerequis_config SET actif=true"); a = nouveau(U1, 'vtc')
        self.assertIn('"copie_depuis_autre_fiche": true', sql(f"SELECT prerequis_signer_document('{a}', 'analyse-besoin', '{SIG}', 300, 100)"))
        self.assertEqual(sql(f"SELECT donnees::text FROM apprenant_documents_completes WHERE apprenant_id='{ancien}'"), '{"_status": "completed", "reponse": "x"}')
        self.assertEqual(sql(f"SELECT donnees->>'reponse' FROM apprenant_documents_completes WHERE apprenant_id='{a}'"), 'x')
    def test_13_ecritures_jamais_bloquees_meme_sans_document(self):
        # Décision du 11/12/2026 (0363) : documents manquants = signalement seul, aucune écriture refusée.
        sql("UPDATE parcours_prerequis_config SET actif=true"); a = nouveau(U1, 'vtc')
        for table in TABLES: sql(f"INSERT INTO {table}(apprenant_id) VALUES ('{a}')", U1)
        self.assertEqual(sql(f"SELECT prerequis_cours_autorise('{a}')", U1), 't')
        self.assertIn('"debloque": false', etat(a, U1))
        completer(a)
        for table in TABLES: sql(f"INSERT INTO {table}(apprenant_id) VALUES ('{a}')", U1)
        self.assertEqual(sql(f"SELECT prerequis_cours_autorise('{a}')", U1), 't')
    def test_14_ancien_admin_et_service_non_restreints(self):
        ancien = nouveau(U1, 'vtc')
        for table in TABLES: sql(f"INSERT INTO {table}(apprenant_id) VALUES ('{ancien}')", U1)
        sql("UPDATE parcours_prerequis_config SET actif=true"); a = nouveau(U2, 'vtc')
        sql(f"INSERT INTO user_roles VALUES ('{ADM}','admin')")
        for table in TABLES:
            sql(f"INSERT INTO {table}(apprenant_id) VALUES ('{a}')", ADM)
            sql(f"INSERT INTO {table}(apprenant_id) VALUES ('{a}')")
        self.assertEqual(sql("SELECT count(*) FROM apprenant_module_completion"), '3')
    def test_15_rpc_submit_quiz_attempt_jamais_refuse(self):
        sql("UPDATE parcours_prerequis_config SET actif=true"); a = nouveau(U1, 'vtc')
        args = f"'{a}','module_2_exo_1','quiz','{{\"1-q1\":[\"A\"]}}'::jsonb"
        sql(f"SELECT submit_quiz_attempt({args})", U1)
        self.assertEqual(sql("SELECT status FROM reponses_apprenants"), 'submitted')
    def test_16_lecture_contenu_jamais_refusee(self):
        sql("UPDATE parcours_prerequis_config SET actif=true"); a = nouveau(U1, 'vtc')
        self.assertEqual(sql("SET ROLE authenticated; SELECT count(*) FROM module_editor_state; RESET ROLE", U1), '1')
        completer(a)
        self.assertEqual(sql("SET ROLE authenticated; SELECT count(*) FROM module_editor_state; RESET ROLE", U1), '1')
    def test_17_jpeg_historique_meme_document_et_empreinte(self):
        ancien = nouveau(U2, 'vtc')
        for i, (t, d) in enumerate(COMPLETS.items()): doc(ancien, t, d.replace(signatureDe(t), JPEG.replace('SkZJRg==', f'SkZJRg{chr(65+i)}')))
        attest(ancien)
        sql("UPDATE parcours_prerequis_config SET actif=true"); a = nouveau(U1, 'vtc')
        self.assertIn('"debloque": true', etat(a, U1))
        self.assertEqual(sql("SELECT count(*) FROM prerequis_signatures_verifiees"), '4')
        self.assertEqual(sql(f"SELECT count(*) FROM apprenant_documents_completes WHERE apprenant_id='{a}'"), '0')
    def test_18_service_de_sauvegarde_jamais_verrouille(self):
        sql("UPDATE parcours_prerequis_config SET actif=true"); a = nouveau(U1, 'vtc')
        self.assertEqual(sql(f"SET ROLE service_role; SELECT prerequis_cours_autorise('{a}'); RESET ROLE"), 't')
        completer(a)
        self.assertEqual(sql(f"SET ROLE service_role; SELECT prerequis_cours_autorise('{a}'); RESET ROLE"), 't')
    def test_19_meme_image_refusee_sur_deux_documents(self):
        sql("UPDATE parcours_prerequis_config SET actif=true"); a = nouveau(U1, 'vtc')
        doc(a, 'test-competences', COMPLETS['test-competences'])
        doc(a, 'analyse-besoin', COMPLETS['test-competences'])
        self.assertEqual(sql(f"SELECT prerequis_attester_signature(id,'{signatureDe('test-competences')}',300,100) FROM apprenant_documents_completes WHERE apprenant_id='{a}' AND type_document='test-competences'"), 't')
        self.assertEqual(sql(f"SELECT prerequis_attester_signature(id,'{signatureDe('test-competences')}',300,100) FROM apprenant_documents_completes WHERE apprenant_id='{a}' AND type_document='analyse-besoin'"), 'f')
        with self.assertRaisesRegex(RuntimeError, 'P0582'): sql(f"SELECT prerequis_signer_document('{a}','analyse-besoin','{signatureDe('test-competences')}',300,100)")
        self.assertEqual(sql("SELECT count(*) FROM prerequis_signatures_verifiees"), '1')
    def test_20_ta_va_presentiel_elearning_meme_regle(self):
        sql("UPDATE parcours_prerequis_config SET actif=true")
        for type_ in ('ta','va','ta-e','va-e'):
            a = nouveau(U1, type_, email=f'{type_}@example.invalid')
            self.assertIn('"debloque": false', etat(a, U1)); self.assertEqual(sql(f"SELECT prerequis_cours_autorise('{a}')", U1), 't')
            completer(a)
            if type_.endswith('-e'):
                doc(a, 'dossier-bienvenue', bienvenue()); sql(f"SELECT prerequis_attester_signature(id, signature_document_extraite(donnees),300,100) FROM apprenant_documents_completes WHERE apprenant_id='{a}' AND type_document='dossier-bienvenue'")
            self.assertIn('"debloque": true', etat(a, U1))

def main():
    subprocess.run(AS_USER + ['initdb', '-D', DATA, '-A', 'trust', '--no-locale', '-E', 'UTF8', '-U', 'lovable'], check=True, stdout=subprocess.DEVNULL, env=ENV)
    subprocess.run(AS_USER + ['pg_ctl', '-D', DATA, '-l', TEMP + '/pg.log', '-o', f'-k {TEMP} -p {PORT} -h ""', '-w', 'start'], check=True, stdout=subprocess.DEVNULL, env=ENV)
    try:
        subprocess.run(AS_USER + ['createdb', '-h', TEMP, '-p', PORT, '-U', 'lovable', 't'], check=True, env=ENV)
        r = subprocess.run(AS_USER + ['psql', '-h', TEMP, '-p', PORT, '-U', 'lovable', '-d', 't', '-v', 'ON_ERROR_STOP=1', '-q', '-c', BASE], capture_output=True, text=True, env=ENV)
        if r.returncode: raise SystemExit(r.stderr)
        fichiers = [str(ROOT / 'drizzle/migrations/0329_quiz_ids_longs_remise.sql')] + sorted(glob.glob(str(ROOT / 'drizzle/migrations/034[4-8]_*.sql'))) + sorted(glob.glob(str(ROOT / 'drizzle/migrations/035[3-5]_*.sql')))
        for f in fichiers:
            r = subprocess.run(AS_USER + ['psql', '-h', TEMP, '-p', PORT, '-U', 'lovable', '-d', 't', '-v', 'ON_ERROR_STOP=1', '-q', '-f', f], capture_output=True, text=True, env=ENV)
            if r.returncode: raise SystemExit(f + ': ' + r.stderr)
        # 0363 : seule la partie « prérequis non bloquants » concerne ce contrat (le registre de suivi a son propre contrat).
        partie = (ROOT / 'drizzle/migrations/0363_suivi_pedagogique_exercice_prerequis_non_bloquant.sql').read_text().split('-- 2. Registre')[0]
        r = subprocess.run(AS_USER + ['psql', '-h', TEMP, '-p', PORT, '-U', 'lovable', '-d', 't', '-v', 'ON_ERROR_STOP=1', '-q', '-c', partie], capture_output=True, text=True, env=ENV)
        if r.returncode: raise SystemExit('0363: ' + r.stderr)
        if not unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(Contrat)).wasSuccessful(): raise SystemExit(1)
    finally:
        subprocess.run(AS_USER + ['pg_ctl', '-D', DATA, '-m', 'immediate', 'stop'], stdout=subprocess.DEVNULL, env=ENV)
main()
