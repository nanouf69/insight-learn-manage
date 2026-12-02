"""Contrat du CANDIDAT docs/sql-revue/2026-12-02-quiz-instantane-module2.sql sur PostgreSQL JETABLE.

Aucune connexion à la base réelle. Classe concernée : quiz ordinaires du module 2 dont la liste
serveur (module_editor_state) est exactement celle affichée. Vérifie : liste dérivée par le serveur,
note calculée par le serveur (tout-ou-rien), réponse manquante/vide refusée, clé étrangère jamais comptée,
autre compte refusé, contenu modifié après ouverture = nouvelle génération (l'ancienne conservée),
rejeu après remise immuable, anciennes remises et quiz exclus (7, 72, 62, Bilans) inchangés.
Usage : python3 src/test/quiz_instantane_module2_sql_contract.py
"""
import json, re, subprocess, unittest
import validation_admin_preuve_legacy_sql_contract as base
from validation_admin_preuve_legacy_sql_contract import sql, err, as_user, A, U, B, UB, ADMIN
import quiz_instantane_ouverture_sql_contract as v1

CAND = base.ROOT / 'docs/sql-revue/2026-12-02-quiz-instantane-module2.sql'
ACTIVATION = re.search(r"INSERT INTO public\.quiz_instantane_exercices\(module_id.*?DO NOTHING;", CAND.read_text(), re.S).group(0)

def q(qid, bonnes):
    return {"id": qid, "enonce": f"Q{qid}", "choix": [{"lettre": l, "texte": l, "correct": l in bonnes} for l in "ABC"]}

def editeur(q1=None):
    q1 = q1 if q1 is not None else [q(6, "A"), q(7, "BC")]
    return json.dumps({"exercices": [
        {"id": 1, "actif": True, "questions": q1, "deletedQuestionIds": [99]},
        {"id": 7, "actif": True, "questions": [q(1, "A"), q(2, "A")]},
    ]})

def ouvrir(uid, ex, aid=A):
    return as_user(uid, f"SELECT array_to_string(question_ids, ',') FROM public.ouvrir_quiz_instantane('{aid}', '{ex}')")

def remettre(uid, ex, rep, aid=A, score=100, bonnes=99, total=99):
    r = json.dumps(rep).replace("'", "''")
    return as_user(uid, f"SELECT score||'|'||bonnes_reponses||'|'||total_questions FROM public.submit_quiz_attempt('{aid}', '{ex}', 'quiz', '{r}'::jsonb, {score}, {bonnes}, {total})")

class Module2(unittest.TestCase):
    def setUp(self):
        sql("ALTER TABLE quiz_instantanes_ouverture DISABLE TRIGGER USER; DELETE FROM quiz_instantanes_ouverture;"
            " ALTER TABLE quiz_instantanes_ouverture ENABLE TRIGGER USER; DELETE FROM quiz_instantane_exercices;"
            " DELETE FROM reponses_apprenants; DELETE FROM module_editor_state;")
        sql(f"INSERT INTO module_editor_state(module_id, module_data) VALUES (2, '{editeur()}')")
        sql(ACTIVATION)

    def test_01_activation_limitee_aux_douze_quiz(self):
        self.assertEqual(sql("SELECT string_agg(exercice_id::text, ',' ORDER BY exercice_id) FROM quiz_instantane_exercices WHERE module_id=2 AND actif"),
                         '1,2,3,4,5,6,50,60,61,80,81,82')
        self.assertEqual(sql("SELECT count(*) FROM quiz_instantane_exercices WHERE module_id<>2 OR exercice_id IN (7,62,72)"), '0')

    def test_02_normal_note_calculee_par_le_serveur(self):
        self.assertEqual(sql(ouvrir(U, 'module_2_exo_1')), '6,7')
        # Le navigateur annonce 100 % / 99 bonnes : ignoré. Q6 juste, Q7 incomplète (B seul) = fausse.
        self.assertEqual(sql(remettre(U, 'module_2_exo_1', {"1-6": ["A"], "1-7": ["B"]})), '50|1|2')
        self.assertEqual(sql(remettre(U, 'module_2_exo_1', {"1-6": ["A"], "1-7": ["C", "B"]})), '100|2|2')

    def test_03_manquante_et_vide_refusees_sans_ecriture(self):
        sql(ouvrir(U, 'module_2_exo_1'))
        self.assertIn('incomplètes', err(remettre(U, 'module_2_exo_1', {"1-6": ["A"]})))
        self.assertIn('incomplètes', err(remettre(U, 'module_2_exo_1', {"1-6": ["A"], "1-7": []})))
        self.assertIn('incomplètes', err(remettre(U, 'module_2_exo_1', {"1-6": ["A"], "1-7": " "})))
        self.assertEqual(sql("SELECT count(*) FROM reponses_apprenants"), '0')

    def test_04_cle_etrangere_ou_supprimee_jamais_comptee(self):
        sql(ouvrir(U, 'module_2_exo_1'))
        # Q99 supprimée et Q500 inconnue : conservées dans la remise, ni couverture ni point.
        self.assertIn('incomplètes', err(remettre(U, 'module_2_exo_1', {"1-6": ["A"], "1-99": ["A"], "1-500": ["A"]})))
        self.assertEqual(sql("SELECT count(*) FROM reponses_apprenants"), '0')
        self.assertEqual(sql(remettre(U, 'module_2_exo_1', {"1-6": ["B"], "1-7": ["B"], "1-99": ["A"], "1-500": ["A"]})), '0|0|2')
        self.assertEqual(sql("SELECT reponses ? '1-500' FROM reponses_apprenants"), 't')

    def test_05_autre_compte(self):
        self.assertIn('non autorisé', err(ouvrir(UB, 'module_2_exo_1')))
        sql(ouvrir(UB, 'module_2_exo_1', aid=B))
        self.assertIn('Instantané serveur absent', err(remettre(U, 'module_2_exo_1', {"1-6": ["A"], "1-7": ["B"]})))
        self.assertIn('Not allowed', err(remettre(UB, 'module_2_exo_1', {"1-6": ["A"], "1-7": ["B"]})))

    def test_06_contenu_modifie_apres_ouverture_avant_remise(self):
        sql(ouvrir(U, 'module_2_exo_1'))
        sql(f"UPDATE module_editor_state SET module_data='{editeur([q(6, 'B'), q(7, 'BC'), q(8, 'A')])}'")
        self.assertEqual(sql(ouvrir(U, 'module_2_exo_1')), '6,7,8')
        self.assertEqual(sql("SELECT string_agg(generation||':'||array_to_string(question_ids, ','), ' ' ORDER BY generation) FROM quiz_instantanes_ouverture"),
                         '1:6,7 2:6,7,8')
        self.assertIn('incomplètes', err(remettre(U, 'module_2_exo_1', {"1-6": ["A"], "1-7": ["B"]})))
        self.assertEqual(sql(remettre(U, 'module_2_exo_1', {"1-6": ["B"], "1-7": ["B", "C"], "1-8": ["A"]})), '100|3|3')
        # Réouverture sans changement : même génération rejouée, aucune ligne ajoutée.
        self.assertEqual(sql("SELECT count(*) FROM quiz_instantanes_ouverture"), '2')

    def test_07_rejeu_apres_remise_immuable(self):
        sql(ouvrir(U, 'module_2_exo_1'))
        sql(remettre(U, 'module_2_exo_1', {"1-6": ["A"], "1-7": ["B", "C"]}))
        sql(f"UPDATE module_editor_state SET module_data='{editeur([q(6, 'A')])}'")
        self.assertEqual(sql(ouvrir(U, 'module_2_exo_1')), '6,7')
        self.assertEqual(sql("SELECT count(*) FROM quiz_instantanes_ouverture"), '1')
        self.assertIn('ajout seul', err("UPDATE quiz_instantanes_ouverture SET corriges='{}'"))
        self.assertIn('ajout seul', err("DELETE FROM quiz_instantanes_ouverture"))
        self.assertIn('permission denied', err(as_user(U, "UPDATE quiz_instantane_exercices SET actif=false")))
        self.assertIn('permission denied', err(as_user(U, f"INSERT INTO quiz_instantanes_ouverture(apprenant_id,exercice_id,module_id,question_ids,question_versions,empreinte) VALUES ('{A}','module_2_exo_2',2,'{{x}}','{{x}}','x')")))

    def test_08_anciennes_remises_intactes(self):
        # Remise historique déjà en base (les déclencheurs ne rejouent jamais une ligne existante).
        sql(f"ALTER TABLE reponses_apprenants DISABLE TRIGGER USER; INSERT INTO reponses_apprenants(apprenant_id, exercice_id, reponses, status, submitted_at, score, created_at) VALUES ('{A}','module_2_exo_1','{{\"1-6\": [\"C\"]}}','submitted', now()-interval '3 day', 12, now()-interval '3 day'); ALTER TABLE reponses_apprenants ENABLE TRIGGER USER")
        avant = sql("SELECT md5(row(reponses, score, submitted_at)::text) FROM reponses_apprenants")
        self.assertIn('antérieure', err(ouvrir(U, 'module_2_exo_1')))
        self.assertEqual(sql("SELECT count(*) FROM quiz_instantanes_ouverture"), '0')
        self.assertEqual(sql("SELECT md5(row(reponses, score, submitted_at)::text) FROM reponses_apprenants"), avant)

    def test_09_brouillon_commence_avant_activation(self):
        sql(f"INSERT INTO reponses_apprenants(apprenant_id, exercice_id, reponses, status, created_at) VALUES ('{A}','module_2_exo_1','{{}}','draft', now()-interval '1 day')")
        sql("UPDATE quiz_instantane_exercices SET active_le = now()")
        self.assertIn('antérieure', err(ouvrir(U, 'module_2_exo_1')))
        self.assertEqual(sql(remettre(U, 'module_2_exo_1', {"1-6": ["A"]}, score=40, bonnes=1, total=2)), '40|1|2')

    def test_10_quiz_exclu_regle_precedente(self):
        self.assertIn('non disponible', err(ouvrir(U, 'module_2_exo_7')))
        self.assertEqual(sql(remettre(U, 'module_2_exo_7', {"7-1": ["A"]}, score=50, bonnes=1, total=2)), '50|1|2')
        self.assertIn('non disponible', err(ouvrir(U, 'module_4_exo_100')))

    def test_11_question_sans_corrige_refusee(self):
        sql(f"UPDATE module_editor_state SET module_data='{editeur([q(6, 'A'), {'id': 7, 'choix': [{'lettre': 'A'}]}])}'")
        self.assertIn('sans corrigé', err(ouvrir(U, 'module_2_exo_1')))
        self.assertEqual(sql("SELECT count(*) FROM quiz_instantanes_ouverture"), '0')

    def test_12_progression_par_instantane_malgre_anciens_numeros(self):
        det = json.dumps([{"exerciceId": "1", "questionId": i, "reponseEleve": None, "reponseCorrecte": ["A"]} for i in ("1", "2")])
        sql(f"DELETE FROM apprenant_module_completion WHERE module_id=2; INSERT INTO apprenant_module_completion VALUES ('{A}', 2, 'in_progress', NULL, 50, '{det}')")
        etat2 = lambda: sql(as_user(ADMIN, f"SELECT coalesce(preuve_complete::text,'null') FROM public.etat_completion_modules('{A}') WHERE module_id=2"))
        self.assertEqual(etat2(), 'false')
        sql(ouvrir(U, 'module_2_exo_1'))
        sql(remettre(U, 'module_2_exo_1', {"1-6": ["B"], "1-7": ["B"]}))  # note 0 : remise complète ≠ réussite
        self.assertEqual(etat2(), 'true')
        sql(f"DELETE FROM apprenant_module_completion WHERE module_id=2")

def main():
    subprocess.run(base.AS_USER + ['initdb', '-D', base.DATA, '-A', 'trust', '--no-locale', '-U', 'lovable'], check=True, stdout=subprocess.DEVNULL)
    subprocess.run(base.AS_USER + ['pg_ctl', '-D', base.DATA, '-l', base.TEMP + '/pg.log', '-o', f'-k {base.TEMP} -p {base.PORT} -h ""', '-w', 'start'], check=True, stdout=subprocess.DEVNULL)
    try:
        subprocess.check_call(['psql', '-X', '-q', '-h', base.TEMP, '-p', base.PORT, '-U', 'lovable', '-d', 'postgres', '-c', 'CREATE DATABASE t'])
        sql(base.STUBS); sql(v1.EXTRA)
        for f in ('fn_has_role.sql', 'fn_est_proprietaire_apprenant.sql'):
            sql((base.ROOT / 'src/test/fixtures' / f).read_text())
        sql(base.POL)
        for m in (base.MIG, base.MIG2, base.MIG3, CAND, base.ROOT / 'docs/sql-revue/2026-12-02-quiz-instantane-contournement.sql'):
            sql(m.read_text())
        sql(f"INSERT INTO apprenants VALUES ('{A}','{U}'),('{B}','{UB}'); INSERT INTO user_roles VALUES ('{ADMIN}','admin');")
        r = unittest.TextTestRunner(verbosity=2).run(unittest.TestLoader().loadTestsFromTestCase(Module2))
        return 0 if r.wasSuccessful() else 1
    finally:
        subprocess.run(base.AS_USER + ['pg_ctl', '-D', base.DATA, '-m', 'immediate', 'stop'], stdout=subprocess.DEVNULL)

if __name__ == '__main__':
    raise SystemExit(main())
