"""Contrat du contournement 0313 → candidat docs/sql-revue/2026-12-02-quiz-instantane-contournement.sql.

PostgreSQL JETABLE uniquement. Charge les VRAIES politiques RLS de reponses_apprenants et la VRAIE
définition de save_module_completion (capture lecture seule du 02/12 :
src/test/fixtures/quiz_contournement_live_20261202.sql), puis 0313 et le candidat.
Prouve d'abord que le contournement existe AVANT le candidat (INSERT direct « submitted » partiel puis
validation du module avec details=[]), puis qu'il est fermé APRÈS, sans toucher aux anciennes tentatives.
Limite : les autres déclencheurs réels de reponses_apprenants (gardes Bilans, EB, etc.) ne sont pas chargés.
Usage : python3 src/test/quiz_instantane_contournement_sql_contract.py
"""
import json, subprocess, unittest
import validation_admin_preuve_legacy_sql_contract as base
from validation_admin_preuve_legacy_sql_contract import sql, err, as_user, A, U, B, UB, ADMIN
import quiz_instantane_ouverture_sql_contract as v1
import quiz_instantane_module2_sql_contract as m2

CAND = base.ROOT / 'docs/sql-revue/2026-12-02-quiz-instantane-contournement.sql'
LIVE = base.ROOT / 'src/test/fixtures/quiz_contournement_live_20261202.sql'
FIX = base.ROOT / 'src/test/fixtures'

EXTRA = '''
ALTER TABLE public.apprenant_module_completion ADD COLUMN id uuid DEFAULT gen_random_uuid(), ADD COLUMN score_obtenu int,
  ADD COLUMN score_max int, ADD CONSTRAINT amc_unique UNIQUE (apprenant_id, module_id);
CREATE TABLE public.module_regles_validation(module_id int, contient_questions boolean, protection_serveur boolean);
CREATE TABLE public.apprenant_connexions(apprenant_id uuid, user_id uuid, started_at timestamptz, last_seen_at timestamptz, last_action_at timestamptz, ended_at timestamptz);
CREATE TABLE public.comptes_test_techniques(apprenant_id uuid);
ALTER TABLE public.reponses_apprenants ADD COLUMN tentative int DEFAULT 1;
CREATE TABLE IF NOT EXISTS public.reponses_apprenants_historique(apprenant_id uuid, user_id uuid, exercice_id text, exercice_type text, tentative int,
  reponses jsonb, score numeric, bonnes_reponses int, total_questions int, status text, submitted_at timestamptz);
CREATE FUNCTION public.quiz_lyon_reponses_completes(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated, service_role;
'''

def editeur():
    # Module 2 : quiz 1 et 2 activés (instantané), quiz 7 exclu (ancienne règle).
    return json.dumps({"exercices": [
        {"id": 1, "titre": "Quiz 1", "actif": True, "questions": [m2.q(6, "A"), m2.q(7, "BC")]},
        {"id": 2, "titre": "Quiz 2", "actif": True, "questions": [m2.q(1, "A")]},
        {"id": 7, "titre": "Quiz 7", "actif": True, "questions": [m2.q(1, "A"), m2.q(2, "A")]},
    ]})

def direct_insert(uid, ex, rep, aid=A, score=100):
    r = json.dumps(rep)
    return as_user(uid, f"INSERT INTO reponses_apprenants(apprenant_id,user_id,exercice_id,reponses,status,completed,submitted_at,score,bonnes_reponses,total_questions)"
                        f" VALUES ('{aid}','{uid}','{ex}','{r}','submitted',false,now(),{score},99,99)")

def valider_module(uid, aid=A, details='[]'):
    return as_user(uid, f"SELECT status FROM public.save_module_completion('{aid}', 2, true, 100, 999, 999, '{details}'::jsonb)")

def ouvrir(uid, ex, aid=A): return m2.ouvrir(uid, ex, aid)

def remettre(uid, ex, rep, aid=A):
    return as_user(uid, f"SELECT score||'|'||bonnes_reponses||'|'||total_questions FROM public.submit_quiz_attempt('{aid}','{ex}','quiz','{json.dumps(rep)}'::jsonb,100,99,99)")

COMPLET = {'module_2_exo_1': {"1-6": ["A"], "1-7": ["B", "C"]}, 'module_2_exo_2': {"2-1": ["A"]}, 'module_2_exo_7': {"7-1": ["A"], "7-2": ["A"]}}

def reset():
    sql("ALTER TABLE quiz_instantanes_ouverture DISABLE TRIGGER USER; DELETE FROM quiz_instantanes_ouverture;"
        " ALTER TABLE quiz_instantanes_ouverture ENABLE TRIGGER USER; DELETE FROM quiz_instantane_exercices;"
        " ALTER TABLE reponses_apprenants DISABLE TRIGGER USER; DELETE FROM reponses_apprenants; ALTER TABLE reponses_apprenants ENABLE TRIGGER USER;"
        " DELETE FROM apprenant_module_completion; DELETE FROM module_editor_state;")
    sql(f"INSERT INTO module_editor_state(module_id, module_data) VALUES (2, '{editeur()}')")
    sql("INSERT INTO quiz_instantane_exercices(module_id, exercice_id, actif, motif, active_le) VALUES (2,1,true,'t',now()-interval '1 hour'),(2,2,true,'t',now()-interval '1 hour')")

def statut_module(aid=A):
    return sql(f"SELECT coalesce((SELECT status FROM apprenant_module_completion WHERE apprenant_id='{aid}' AND module_id=2),'aucun')")

class Apres(unittest.TestCase):
    def setUp(self): reset()

    def test_01_insert_direct_submitted_partiel_refuse(self):
        self.assertIn('Instantané serveur absent', err(direct_insert(U, 'module_2_exo_1', {"1-6": ["A"]})))
        sql(ouvrir(U, 'module_2_exo_1'))
        self.assertIn('incomplètes', err(direct_insert(U, 'module_2_exo_1', {"1-6": ["A"]})))
        self.assertEqual(sql("SELECT count(*) FROM reponses_apprenants"), '0')

    def test_02_update_brouillon_vers_submitted_partiel_refuse(self):
        sql(ouvrir(U, 'module_2_exo_1'))
        sql(as_user(U, f"INSERT INTO reponses_apprenants(apprenant_id,user_id,exercice_id,reponses,status,completed) VALUES ('{A}','{U}','module_2_exo_1','{{\"1-6\":[\"A\"]}}','draft',false)"))
        self.assertIn('incomplètes', err(as_user(U, "UPDATE reponses_apprenants SET status='submitted', submitted_at=now(), score=100")))
        self.assertEqual(sql("SELECT status||'|'||coalesce(score::text,'-') FROM reponses_apprenants"), 'draft|-')

    def test_02b_brouillon_completed_true_converti_en_remise_refuse(self):
        # trg_protect_reponses_apprenants_terminal (réel) transforme completed=true en « submitted ».
        sql(ouvrir(U, 'module_2_exo_1'))
        self.assertIn('incomplètes', err(as_user(U, f"INSERT INTO reponses_apprenants(apprenant_id,user_id,exercice_id,reponses,status,completed) VALUES ('{A}','{U}','module_2_exo_1','{{\"1-6\":[\"A\"]}}','draft',true)")))
        sql(as_user(U, f"INSERT INTO reponses_apprenants(apprenant_id,user_id,exercice_id,reponses,status,completed) VALUES ('{A}','{U}','module_2_exo_1','{{\"1-6\":[\"A\"]}}','draft',false)"))
        self.assertIn('incomplètes', err(as_user(U, "UPDATE reponses_apprenants SET completed=true")))
        self.assertEqual(sql("SELECT status||'|'||completed FROM reponses_apprenants"), 'draft|false')

    def test_03_direct_complet_note_recalculee_par_le_serveur(self):
        sql(ouvrir(U, 'module_2_exo_1'))
        sql(direct_insert(U, 'module_2_exo_1', {"1-6": ["A"], "1-7": ["B"]}, score=100))
        self.assertEqual(sql("SELECT score||'|'||bonnes_reponses||'|'||total_questions FROM reponses_apprenants"), '50|1|2')

    def test_04_validation_details_vides_et_score_invente_refusee(self):
        sql(ouvrir(U, 'module_2_exo_1')); sql(ouvrir(U, 'module_2_exo_2'))
        sql(remettre(U, 'module_2_exo_1', COMPLET['module_2_exo_1'])); sql(remettre(U, 'module_2_exo_7', COMPLET['module_2_exo_7']))
        # Quiz 2 : remise partielle impossible par la table ni par la RPC → le module reste non validé.
        self.assertIn('incomplètes', err(direct_insert(U, 'module_2_exo_2', {})))
        self.assertIn('Quiz 2', err(valider_module(U)))
        self.assertEqual(statut_module(), 'aucun')

    def test_05_parcours_normal_complet(self):
        sql(ouvrir(U, 'module_2_exo_1')); sql(ouvrir(U, 'module_2_exo_2'))
        for ex, rep in COMPLET.items():
            sql(remettre(U, ex, rep))
        self.assertEqual(sql(valider_module(U)), 'completed')

    def test_06_tentative_anterieure_inchangee(self):
        # Brouillon commencé avant l'activation (sans instantané) : règle précédente, remise et validation acceptées.
        sql(f"INSERT INTO reponses_apprenants(apprenant_id,user_id,exercice_id,reponses,status,created_at) VALUES ('{A}','{U}','module_2_exo_2','{{}}','draft', now()-interval '2 day')")
        sql(f"ALTER TABLE reponses_apprenants DISABLE TRIGGER USER; INSERT INTO reponses_apprenants(apprenant_id,user_id,exercice_id,reponses,status,submitted_at,score,created_at) VALUES ('{A}','{U}','module_2_exo_1','{{\"1-6\":[\"C\"]}}','submitted',now()-interval '3 day',12,now()-interval '3 day'); ALTER TABLE reponses_apprenants ENABLE TRIGGER USER")
        avant = sql("SELECT md5(row(reponses,score,submitted_at)::text) FROM reponses_apprenants WHERE exercice_id='module_2_exo_1'")
        self.assertEqual(sql(remettre(U, 'module_2_exo_2', {"2-1": ["B"]})), '100|99|99')  # ancienne règle, valeurs d'origine
        sql(remettre(U, 'module_2_exo_7', COMPLET['module_2_exo_7']))
        self.assertEqual(sql(valider_module(U)), 'completed')
        self.assertEqual(sql("SELECT md5(row(reponses,score,submitted_at)::text) FROM reponses_apprenants WHERE exercice_id='module_2_exo_1'"), avant)

    def test_07_autre_compte_service_et_admin(self):
        sql(ouvrir(U, 'module_2_exo_1'))
        self.assertIn('row-level security', err(direct_insert(UB, 'module_2_exo_1', COMPLET['module_2_exo_1'])))
        # Service (sans compte connecté) : même contrôle, aucune exemption.
        self.assertIn('incomplètes', err(f"SET ROLE service_role; INSERT INTO reponses_apprenants(apprenant_id,exercice_id,reponses,status,submitted_at) VALUES ('{A}','module_2_exo_1','{{\"1-6\":[\"A\"]}}','submitted',now())"))
        self.assertIn('absent', err(f"INSERT INTO reponses_apprenants(apprenant_id,exercice_id,reponses,status,submitted_at) VALUES ('{B}','module_2_exo_1','{{}}','submitted',now())"))
        # Admin connecté : exception conservée (correction manuelle).
        sql(as_user(ADMIN, f"INSERT INTO reponses_apprenants(apprenant_id,exercice_id,reponses,status,submitted_at,score) VALUES ('{B}','module_2_exo_1','{{}}','submitted',now(),40)"))
        self.assertEqual(sql(f"SELECT score FROM reponses_apprenants WHERE apprenant_id='{B}'"), '40')

    def test_08_etat_lecture_seule_pas_de_faux_termine(self):
        sql(ouvrir(U, 'module_2_exo_1'))
        err(direct_insert(U, 'module_2_exo_1', {"1-6": ["A"]})); err(valider_module(U))
        self.assertEqual(sql(as_user(ADMIN, f"SELECT count(*) FROM public.etat_completion_modules('{A}') WHERE status_effectif='completed'")), '0')
        self.assertEqual(statut_module(), 'aucun')

    def test_09_remise_soumise_non_modifiable_par_eleve(self):
        sql(ouvrir(U, 'module_2_exo_1'))
        sql(remettre(U, 'module_2_exo_1', COMPLET['module_2_exo_1']))
        sql(as_user(U, "UPDATE reponses_apprenants SET score=0, reponses='{}'"))  # politique : completed=true → 0 ligne
        self.assertEqual(sql("SELECT score FROM reponses_apprenants"), '100')

def avant_candidat():
    """Le contournement existe bien sur les définitions réelles avant le candidat."""
    reset()
    sql(ouvrir(U, 'module_2_exo_1'))
    sql(direct_insert(U, 'module_2_exo_1', {"1-6": ["A"]}))
    sql(direct_insert(U, 'module_2_exo_2', {}))
    sql(direct_insert(U, 'module_2_exo_7', {}))
    assert sql(valider_module(U)) == 'completed', 'contournement non reproduit'
    print('AVANT candidat : contournement reproduit (remises partielles écrites par l’élève, module validé avec details=[])')

def main():
    subprocess.run(base.AS_USER + ['initdb', '-D', base.DATA, '-A', 'trust', '--no-locale', '-U', 'lovable'], check=True, stdout=subprocess.DEVNULL)
    subprocess.run(base.AS_USER + ['pg_ctl', '-D', base.DATA, '-l', base.TEMP + '/pg.log', '-o', f'-k {base.TEMP} -p {base.PORT} -h ""', '-w', 'start'], check=True, stdout=subprocess.DEVNULL)
    try:
        subprocess.check_call(['psql', '-X', '-q', '-h', base.TEMP, '-p', base.PORT, '-U', 'lovable', '-d', 'postgres', '-c', 'CREATE DATABASE t'])
        sql(base.STUBS); sql(v1.EXTRA); sql(EXTRA)
        for f in ('fn_has_role.sql', 'fn_est_proprietaire_apprenant.sql', 'fn_is_current_user_apprenant.sql', 'fn_est_compte_test.sql'):
            sql((FIX / f).read_text())
        sql(base.POL)
        for m in (base.MIG, base.MIG2, base.MIG3, m2.CAND):
            sql(m.read_text())
        # Vraies politiques et vrais droits de reponses_apprenants, vraie save_module_completion (0308).
        sql("DROP POLICY r_sel ON reponses_apprenants; GRANT SELECT, INSERT, UPDATE, DELETE ON reponses_apprenants TO anon, authenticated, service_role;")
        sql(LIVE.read_text())
        sql(f"INSERT INTO apprenants VALUES ('{A}','{U}'),('{B}','{UB}'); INSERT INTO user_roles VALUES ('{ADMIN}','admin');")
        avant_candidat()
        sql(CAND.read_text())
        r = unittest.TextTestRunner(verbosity=2).run(unittest.TestLoader().loadTestsFromTestCase(Apres))
        return 0 if r.wasSuccessful() else 1
    finally:
        subprocess.run(base.AS_USER + ['pg_ctl', '-D', base.DATA, '-m', 'immediate', 'stop'], stdout=subprocess.DEVNULL)

if __name__ == '__main__':
    raise SystemExit(main())
