"""Contrat du CANDIDAT docs/sql-revue/2026-12-02-quiz-instantane-banque.sql sur PostgreSQL JETABLE.

Quiz 2/7, 2/62, 2/72. Vérifie : liste dérivée de la BANQUE (lignes actives, ordre position) pour un quiz
rattaché, jamais la copie JSON ; question ajoutée au JSON seul jamais exigée ; bonne réponse changée avant
remise = nouvelle génération notée avec la nouvelle clé ; après remise = instantané rejoué, note figée ;
manquante/vide/fausse couverture refusées ; INSERT direct « submitted » partiel refusé ; clé supprimée (62)
conservée mais jamais comptée ; note envoyée par le navigateur ignorée ; autre compte refusé ; ancienne
remise intacte. Aucune connexion à la base réelle.
Usage : python3 src/test/quiz_instantane_banque_sql_contract.py
"""
import json, subprocess, unittest
import validation_admin_preuve_legacy_sql_contract as base
from validation_admin_preuve_legacy_sql_contract import sql, err, as_user, A, U, B, UB, ADMIN
import quiz_instantane_module2_sql_contract as m2
from quiz_instantane_module2_sql_contract import q, ouvrir, remettre

CAND = base.ROOT / 'docs/sql-revue/2026-12-02-quiz-instantane-banque.sql'

def editeur():
    return json.dumps({"exercices": [
        {"id": 7, "actif": True, "questions": [q(1, "A"), q(2, "A"), q(3, "A"), q(8, "A")]},  # JSON : 4 dont 8 hors banque
        {"id": 62, "actif": True, "questions": [q(1, "A"), q(40, "A"), q(2, "B")], "deletedQuestionIds": [40]},
        {"id": 72, "actif": True, "questions": [q(1, "A")]},
    ]}).replace("'", "''")

def banque(lid, pos, bonnes, active=True, sec=7):
    ch = json.dumps([{"lettre": l, "texte": l, **({"correct": True} if l in bonnes else {})} for l in "ABC"])
    return (f"INSERT INTO quiz_questions(quiz_id, section_id, legacy_question_id, position, enonce, choix, active) "
            f"VALUES ('dev', {sec}, {lid}, {pos}, 'Q{lid}', '{ch}', {str(active).lower()})")

class Banque(unittest.TestCase):
    def setUp(self):
        sql("ALTER TABLE quiz_instantanes_ouverture DISABLE TRIGGER USER; DELETE FROM quiz_instantanes_ouverture;"
            " ALTER TABLE quiz_instantanes_ouverture ENABLE TRIGGER USER; DELETE FROM quiz_instantane_exercices;"
            " DELETE FROM reponses_apprenants; DELETE FROM module_editor_state; DELETE FROM quiz_questions; DELETE FROM quiz_question_bindings;")
        sql(f"INSERT INTO module_editor_state(module_id, module_data) VALUES (2, '{editeur()}')")
        sql("INSERT INTO quiz_question_bindings(quiz_id, module_id, exercise_id, section_id) VALUES ('dev', 2, 7, 7)")
        # Banque : ordre d'affichage = position (3 avant 1), Q2 désactivée.
        for s in (banque(3, 1, "B"), banque(1, 2, "A"), banque(2, 3, "A", active=False)): sql(s)
        sql(CAND.read_text().split("INSERT INTO public.quiz_instantane_exercices", 1)[1].join(["INSERT INTO public.quiz_instantane_exercices", ""]))

    def test_01_activation_limitee(self):
        self.assertEqual(sql("SELECT string_agg(exercice_id::text, ',' ORDER BY exercice_id) FROM quiz_instantane_exercices WHERE actif"), '7,62,72')

    def test_02_liste_de_la_banque_pas_du_json(self):
        self.assertEqual(sql(ouvrir(U, 'module_2_exo_7')), '3,1')
        # Q8 (JSON seul) et Q2 (désactivée) jamais exigées ; note du navigateur ignorée.
        self.assertEqual(sql(remettre(U, 'module_2_exo_7', {"7-3": ["B"], "7-1": ["C"]})), '50|1|2')

    def test_03_couverture_manquante_vide(self):
        sql(ouvrir(U, 'module_2_exo_7'))
        self.assertIn('incomplètes', err(remettre(U, 'module_2_exo_7', {"7-3": ["B"]})))
        self.assertIn('incomplètes', err(remettre(U, 'module_2_exo_7', {"7-3": ["B"], "7-1": []})))
        # Fausse couverture : réponses à des questions hors liste (JSON seul / désactivée).
        self.assertIn('incomplètes', err(remettre(U, 'module_2_exo_7', {"7-3": ["B"], "7-8": ["A"], "7-2": ["A"]})))
        self.assertEqual(sql("SELECT count(*) FROM reponses_apprenants"), '0')

    def test_04_insert_direct_submitted_partiel_refuse(self):
        sql(ouvrir(U, 'module_2_exo_7'))
        self.assertIn('incomplètes', err(f"INSERT INTO reponses_apprenants(apprenant_id, exercice_id, reponses, status, submitted_at) VALUES ('{A}','module_2_exo_7','{{\"7-3\":[\"B\"]}}','submitted', now())"))
        # (chemin service / fonction serveur : le déclencheur s'applique ; RLS élève réelle : contrat contournement)

    def test_05_bonne_reponse_changee_avant_remise(self):
        sql(ouvrir(U, 'module_2_exo_7'))
        sql("UPDATE quiz_questions SET choix='[{\"lettre\":\"A\",\"correct\":true},{\"lettre\":\"B\"}]', updated_at=now() WHERE legacy_question_id=3")
        self.assertEqual(sql(ouvrir(U, 'module_2_exo_7')), '3,1')
        self.assertEqual(sql("SELECT count(*) FROM quiz_instantanes_ouverture"), '2')
        self.assertEqual(sql(remettre(U, 'module_2_exo_7', {"7-3": ["A"], "7-1": ["A"]})), '100|2|2')

    def test_06_apres_remise_note_figee(self):
        sql(ouvrir(U, 'module_2_exo_7'))
        sql(remettre(U, 'module_2_exo_7', {"7-3": ["B"], "7-1": ["A"]}))
        avant = sql("SELECT md5(row(reponses, score)::text) FROM reponses_apprenants")
        sql("UPDATE quiz_questions SET choix='[{\"lettre\":\"C\",\"correct\":true}]', updated_at=now() WHERE legacy_question_id=3")
        self.assertEqual(sql(ouvrir(U, 'module_2_exo_7')), '3,1')
        self.assertEqual(sql("SELECT count(*) FROM quiz_instantanes_ouverture"), '1')
        self.assertEqual(sql("SELECT md5(row(reponses, score)::text) FROM reponses_apprenants"), avant)

    def test_07_quiz_62_cle_supprimee_conservee_non_comptee(self):
        self.assertEqual(sql(ouvrir(U, 'module_2_exo_62')), '1,2')
        self.assertEqual(sql(remettre(U, 'module_2_exo_62', {"62-1": ["A"], "62-2": ["B"], "62-40": ["A"]})), '100|2|2')
        self.assertEqual(sql("SELECT reponses ? '62-40' FROM reponses_apprenants"), 't')

    def test_08_autre_compte(self):
        self.assertIn('non autorisé', err(ouvrir(UB, 'module_2_exo_7')))

    def test_09_ancienne_remise_intacte(self):
        sql(f"ALTER TABLE reponses_apprenants DISABLE TRIGGER USER; INSERT INTO reponses_apprenants(apprenant_id, exercice_id, reponses, status, submitted_at, score, created_at) VALUES ('{A}','module_2_exo_7','{{\"7-8\": [\"C\"]}}','submitted', now()-interval '3 day', 12, now()-interval '3 day'); ALTER TABLE reponses_apprenants ENABLE TRIGGER USER")
        avant = sql("SELECT md5(row(reponses, score, submitted_at)::text) FROM reponses_apprenants")
        self.assertIn('antérieure', err(ouvrir(U, 'module_2_exo_7')))
        self.assertEqual(sql("SELECT md5(row(reponses, score, submitted_at)::text) FROM reponses_apprenants"), avant)

def main():
    subprocess.run(base.AS_USER + ['initdb', '-D', base.DATA, '-A', 'trust', '--no-locale', '-U', 'lovable'], check=True, stdout=subprocess.DEVNULL)
    subprocess.run(base.AS_USER + ['pg_ctl', '-D', base.DATA, '-l', base.TEMP + '/pg.log', '-o', f'-k {base.TEMP} -p {base.PORT} -h ""', '-w', 'start'], check=True, stdout=subprocess.DEVNULL)
    try:
        subprocess.check_call(['psql', '-X', '-q', '-h', base.TEMP, '-p', base.PORT, '-U', 'lovable', '-d', 'postgres', '-c', 'CREATE DATABASE t'])
        sql(base.STUBS); sql(m2.v1.EXTRA)
        for f in ('fn_has_role.sql', 'fn_est_proprietaire_apprenant.sql'):
            sql((base.ROOT / 'src/test/fixtures' / f).read_text())
        sql(base.POL)
        for mig in (base.MIG, base.MIG2, base.MIG3, m2.CAND, base.ROOT / 'docs/sql-revue/2026-12-02-quiz-instantane-contournement.sql'):
            sql(mig.read_text())
        sql("CREATE TABLE IF NOT EXISTS public.quiz_question_bindings(id uuid DEFAULT gen_random_uuid(), quiz_id text, module_id int, exercise_id bigint, section_id bigint, created_at timestamptz DEFAULT now());"
            "CREATE TABLE IF NOT EXISTS public.quiz_questions(question_id uuid DEFAULT gen_random_uuid(), quiz_id text, section_id bigint, legacy_question_id bigint, position int, enonce text, choix jsonb, active boolean, updated_at timestamptz DEFAULT now());"
            "GRANT SELECT ON quiz_questions, quiz_question_bindings TO authenticated;")
        sql(CAND.read_text().split("INSERT INTO public.quiz_instantane_exercices", 1)[0])
        sql(f"INSERT INTO apprenants VALUES ('{A}','{U}'),('{B}','{UB}'); INSERT INTO user_roles VALUES ('{ADMIN}','admin');")
        r = unittest.TextTestRunner(verbosity=2).run(unittest.TestLoader().loadTestsFromTestCase(Banque))
        return 0 if r.wasSuccessful() else 1
    finally:
        subprocess.run(base.AS_USER + ['pg_ctl', '-D', base.DATA, '-m', 'immediate', 'stop'], stdout=subprocess.DEVNULL)

if __name__ == '__main__':
    raise SystemExit(main())
