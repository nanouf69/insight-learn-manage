"""Contrat des Bilans projetés (0316 + candidat docs/sql-revue/2026-12-02-bilan-projection-instantane.sql).

PostgreSQL JETABLE uniquement, avec les VRAIES politiques RLS de reponses_apprenants, la vraie
save_module_completion et la chaîne réelle 0313 → 0314 → 0315. Aucune connexion à la base réelle.
1. Jeu fictif : liste construite par le serveur depuis les cours (identité historique par énoncé, nouvelles
   questions 900000+), remise complète notée serveur (multichoix), remises directes/partielles/brouillon
   completed refusées, source éditée avant remise = nouvelle génération / après = note figée, ancienne
   tentative (avant activation) intacte, clé historique conservée non comptée, autre compte refusé,
   appel admin conservé, validation du module refusée sans remise prouvée, collision d'identité refusée.
2. Parité (si BILAN_PARITE_DIR contient m2/m4/m9/m10.json, copies lecture seule des contenus) : la fonction
   serveur produit exactement IDs, ordre et corrigés de projeterBilanDepuisCours (vraies fonctions client).
Usage : python3 src/test/bilan_projection_instantane_sql_contract.py
"""
import json, os, pathlib, subprocess, unittest
import validation_admin_preuve_legacy_sql_contract as base
from validation_admin_preuve_legacy_sql_contract import sql, err, as_user, A, U, B, UB, ADMIN
import quiz_instantane_ouverture_sql_contract as v1
import quiz_instantane_module2_sql_contract as m2
import quiz_instantane_contournement_sql_contract as ct

SOURCES = base.ROOT / 'drizzle/migrations/0316_bilan_projection_serveur.sql'
CAND = base.ROOT / 'docs/sql-revue/2026-12-02-bilan-projection-instantane.sql'
TAXI = base.ROOT / 'docs/sql-revue/2026-12-02-bilan-projection-taxi-canon.sql'
BANQUE = base.ROOT / 'docs/sql-revue/2026-12-02-quiz-instantane-banque.sql'
FCVA = base.ROOT / 'docs/sql-revue/2026-12-02-bilan-projection-fc-va.sql'
FCFIN = base.ROOT / 'docs/sql-revue/2026-12-03-bilan-fc-code-fin-module.sql'
FC104 = base.ROOT / 'docs/sql-revue/2026-12-03-bilan-fc-104-reference.sql'
PARITE = pathlib.Path(os.environ.get('BILAN_PARITE_DIR', '/tmp/bp'))

def qq(qid, bonnes, enonce=None, **extra):
    return {"id": qid, "enonce": enonce or f"Q{qid}", "choix": [{"lettre": l, "texte": l, "correct": l in bonnes} for l in "ABCD"], **extra}

def cours(q2_bonnes="B"):
    return json.dumps({"exercices": [
        {"id": 1, "actif": True, "questions": [qq(1, "A", "  Énoncé   UN "), qq(2, q2_bonnes), qq(9, "A")], "deletedQuestionIds": [9]},
        {"id": 2, "actif": True, "questions": [qq(3, "AC")]},
    ]}).replace("'", "''")

def bilan(hist=None):
    hist = hist if hist is not None else [{"id": 5, "enonce": "énoncé un"}, {"id": 777, "enonce": "Ancienne question retirée"}]
    return json.dumps({"exercices": [{"id": 100, "titre": "Bilan A", "actif": True, "questions": hist}]}).replace("'", "''")

def ouvrir(uid, aid=A): return m2.ouvrir(uid, 'module_4_exo_100', aid)
def remettre(uid, rep, aid=A): return ct.remettre(uid, 'module_4_exo_100', rep, aid)
def valider(uid, aid=A):
    return as_user(uid, f"SELECT status FROM public.save_module_completion('{aid}', 4, true, 100, 999, 999, '[]'::jsonb)")
JUSTE = {"100-5": ["A"], "100-901002": ["B"], "100-902003": ["C", "A"]}

def reset(c=None, b=None):
    sql("ALTER TABLE quiz_instantanes_ouverture DISABLE TRIGGER USER; DELETE FROM quiz_instantanes_ouverture;"
        " ALTER TABLE quiz_instantanes_ouverture ENABLE TRIGGER USER; DELETE FROM quiz_instantane_exercices;"
        " ALTER TABLE reponses_apprenants DISABLE TRIGGER USER; DELETE FROM reponses_apprenants; ALTER TABLE reponses_apprenants ENABLE TRIGGER USER;"
        " DELETE FROM apprenant_module_completion; DELETE FROM module_editor_state;")
    sql(f"INSERT INTO module_editor_state(module_id, module_data) VALUES (2, '{c or cours()}'), (4, '{b or bilan()}')")
    sql(CAND.read_text().split("INSERT INTO public.quiz_instantane_exercices", 1)[1].join(["INSERT INTO public.quiz_instantane_exercices", ""]))
    sql("UPDATE quiz_instantane_exercices SET active_le = now() - interval '1 hour'")

class Bilan(unittest.TestCase):
    def setUp(self): reset()

    def test_01_activation_limitee_aux_classes_prouvees(self):
        self.assertEqual(sql("SELECT string_agg(module_id||'/'||exercice_id, ',' ORDER BY module_id, exercice_id) FROM quiz_instantane_exercices WHERE actif"),
                         '4/100,4/101,4/102,4/103,4/104,4/105,4/106,9/100,9/101,9/102,9/103,9/105,9/203,9/204,27/250,27/251,29/104,29/106,81/100,81/102,81/104,81/106,82/100,82/102,82/203,82/204')

    def test_02_liste_construite_par_le_serveur(self):
        # 5 = identité historique (énoncé normalisé), 9 supprimée jamais exigée, 901002/902003 = nouvelles.
        self.assertEqual(sql(ouvrir(U)), '5,901002,902003')

    def test_03_note_serveur_multichoix(self):
        sql(ouvrir(U))
        self.assertEqual(sql(remettre(U, {"100-5": ["A"], "100-901002": ["B"], "100-902003": ["A"]})), '67|2|3')
        reset(); sql(ouvrir(U))
        self.assertEqual(sql(remettre(U, JUSTE)), '100|3|3')

    def test_04_couverture_manquante_vide_fausse(self):
        sql(ouvrir(U))
        self.assertIn('incomplètes', err(remettre(U, {"100-5": ["A"], "100-901002": ["B"]})))
        self.assertIn('incomplètes', err(remettre(U, {**JUSTE, "100-902003": []})))
        self.assertIn('incomplètes', err(remettre(U, {"100-5": ["A"], "100-901002": ["B"], "100-777": ["A"], "100-9": ["A"]})))
        self.assertEqual(sql("SELECT count(*) FROM reponses_apprenants"), '0')

    def test_05_contournements_directs(self):
        sql(ouvrir(U))
        self.assertIn('incomplètes', err(ct.direct_insert(U, 'module_4_exo_100', {"100-5": ["A"]})))
        sql(as_user(U, f"INSERT INTO reponses_apprenants(apprenant_id,user_id,exercice_id,reponses,status) VALUES ('{A}','{U}','module_4_exo_100','{{\"100-5\":[\"A\"]}}','draft')"))
        self.assertIn('incomplètes', err(as_user(U, "UPDATE reponses_apprenants SET status='submitted', submitted_at=now()")))
        self.assertIn('incomplètes', err(as_user(U, "UPDATE reponses_apprenants SET completed=true")))
        # Score inventé ignoré : complet direct recalculé par le serveur.
        reset(); sql(ouvrir(U))
        sql(ct.direct_insert(U, 'module_4_exo_100', {**JUSTE, "100-901002": ["C"]}, score=100))
        self.assertEqual(sql("SELECT score||'|'||bonnes_reponses FROM reponses_apprenants"), '67|2')

    def test_06_source_editee_avant_puis_apres_remise(self):
        sql(ouvrir(U))
        sql(f"UPDATE module_editor_state SET module_data='{cours('D')}' WHERE module_id=2")
        self.assertEqual(sql(ouvrir(U)), '5,901002,902003')
        self.assertEqual(sql("SELECT count(*) FROM quiz_instantanes_ouverture"), '2')
        self.assertEqual(sql(remettre(U, {**JUSTE, "100-901002": ["D"]})), '100|3|3')
        avant = sql("SELECT md5(row(reponses, score)::text) FROM reponses_apprenants")
        sql(f"UPDATE module_editor_state SET module_data='{cours('A')}' WHERE module_id=2")
        sql(ouvrir(U))
        self.assertEqual(sql("SELECT count(*) FROM quiz_instantanes_ouverture"), '2')
        self.assertEqual(sql("SELECT md5(row(reponses, score)::text) FROM reponses_apprenants"), avant)

    def test_07_ancienne_tentative_et_cle_historique(self):
        sql(f"ALTER TABLE reponses_apprenants DISABLE TRIGGER USER; INSERT INTO reponses_apprenants(apprenant_id,user_id,exercice_id,reponses,status,submitted_at,score,created_at) VALUES ('{A}','{U}','module_4_exo_100','{{\"100-777\":[\"C\"],\"100-5\":[\"B\"]}}','submitted',now()-interval '3 day',12,now()-interval '3 day'); ALTER TABLE reponses_apprenants ENABLE TRIGGER USER")
        avant = sql("SELECT md5(row(reponses, score, submitted_at)::text) FROM reponses_apprenants")
        self.assertIn('antérieure', err(ouvrir(U)))
        self.assertEqual(sql(valider(U)), 'completed')  # ancienne règle : travail remis jamais bloqué
        self.assertEqual(sql("SELECT md5(row(reponses, score, submitted_at)::text) FROM reponses_apprenants"), avant)
        # Nouvelle tentative (compte B) : la clé historique 100-777 est conservée mais jamais comptée.
        sql(ouvrir(UB, B))
        self.assertEqual(sql(remettre(UB, {**JUSTE, "100-777": ["A"]}, B)), '100|3|3')
        self.assertEqual(sql(f"SELECT reponses ? '100-777' FROM reponses_apprenants WHERE apprenant_id='{B}'"), 't')

    def test_08_deux_comptes_et_admin(self):
        self.assertIn('non autorisé', err(ouvrir(UB)))
        sql(ouvrir(U))
        self.assertIn('row-level security', err(ct.direct_insert(UB, 'module_4_exo_100', JUSTE)))
        sql(as_user(ADMIN, f"INSERT INTO reponses_apprenants(apprenant_id,exercice_id,reponses,status,submitted_at,score) VALUES ('{B}','module_4_exo_100','{{}}','submitted',now(),40)"))
        self.assertEqual(sql(f"SELECT score FROM reponses_apprenants WHERE apprenant_id='{B}'"), '40')

    def test_09_validation_module_sans_remise_prouvee(self):
        sql(f"ALTER TABLE reponses_apprenants DISABLE TRIGGER USER; INSERT INTO reponses_apprenants(apprenant_id,user_id,exercice_id,reponses,status,submitted_at,score) VALUES ('{A}','{U}','module_4_exo_100','{{\"100-5\":[\"A\"]}}','submitted',now(),100); ALTER TABLE reponses_apprenants ENABLE TRIGGER USER")
        self.assertIn('Bilan A', err(valider(U)))
        self.assertEqual(sql(f"SELECT count(*) FROM apprenant_module_completion WHERE module_id=4"), '0')
        reset(); sql(ouvrir(U)); sql(remettre(U, JUSTE))
        self.assertEqual(sql(valider(U)), 'completed')

    def test_10_collision_refusee(self):
        reset(b=bilan([{"id": 901002, "enonce": "autre"}]))
        self.assertIn('Collision', err(ouvrir(U)))
        self.assertEqual(sql("SELECT count(*) FROM quiz_instantanes_ouverture"), '0')

    def test_11_entree_ancienne_sans_cle_retrouvee_par_reference(self):
        # Énoncé source modifié par l'admin ; l'entrée historique sans clé source porte l'ancien texte :
        # identité conservée grâce à la référence embarquée (même règle que le client), jamais dupliquée.
        sql("DELETE FROM bilan_projection_reference WHERE module_cours=2 AND exercice_id=1 AND question_id=2;"
            "INSERT INTO bilan_projection_reference VALUES (2,1,2,'texte ancien')")
        reset(b=bilan([{"id": 5, "enonce": "énoncé un"}, {"id": 40, "enonce": "  Texte   ANCIEN"}]))
        self.assertEqual(sql(ouvrir(U)), '5,40,902003')

NAT = [(70, 64), (71, 34)]
LOC = [(73, 29), (76, 29), (74, 22), (75, 25)]

def canon_fixture(inactive_nat=None):
    rows = []
    for quiz, secs, cible in (('reglementation-nationale', NAT, 203), ('reglementation-locale', LOC, 204)):
        for sec, n in secs:
            for i in range(1, n + 1):
                actif = 'false' if inactive_nat == (sec, i) else 'true'
                rows.append(f"('{quiz}',{sec},{i},{i},'S{sec}-{i}','[]',{actif})")
                rows.append(f"('bilan-exercices-taxi',{cible},{sec*1000+i},{i},'ancien {sec}-{i}','[]',true)")
    sql("DELETE FROM quiz_questions; INSERT INTO quiz_questions(quiz_id,section_id,legacy_question_id,position,enonce,choix,active) VALUES " + ",".join(rows))

def cours10(bonne_70_1="A"):
    exos = []
    for sec, n in NAT + LOC:
        qs = [qq(i, bonne_70_1 if (sec, i) == (70, 1) else "A", f"S{sec}-{i}") for i in range(1, n + 1)]
        if sec == 71: qs.append(qq(35, "AC", "Nouvelle question nationale"))
        exos.append({"id": sec, "actif": True, "questions": qs})
    return json.dumps({"exercices": exos}).replace("'", "''")

def taxi_reset(c=None):
    reset()
    canon_fixture()
    b9 = json.dumps({"exercices": [{"id": 203, "titre": "Nationale", "actif": True, "questions": [{"id": 70001, "enonce": "S70-1"}]}, {"id": 204, "titre": "Locale", "actif": True, "questions": [{"id": 73001, "enonce": "S73-1"}]}]})
    b27 = json.dumps({"exercices": [{"id": 250, "titre": "Nationale TA", "actif": True, "questions": []}, {"id": 251, "titre": "Locale TA", "actif": True, "questions": []}]})
    sql(f"DELETE FROM module_editor_state WHERE module_id IN (9,10,27); INSERT INTO module_editor_state(module_id, module_data) VALUES (10, '{c or cours10()}'), (9, '{b9}'), (27, '{b27}')")

IDS_203 = [f"{s*1000+i}" for s, n in NAT for i in range(1, n + 1)] + ["971035"]
IDS_204 = [f"{s*1000+i}" for s, n in LOC for i in range(1, n + 1)]
def juste(ex, ids): return {f"{ex}-{i}": (["A", "C"] if i == "971035" else ["A"]) for i in ids}

class TaxiCanon(unittest.TestCase):
    def setUp(self): taxi_reset()

    def test_t1_listes_serveur_203_204_250_251(self):
        self.assertEqual(sql(m2.ouvrir(U, 'module_9_exo_203', A)), ",".join(IDS_203))
        self.assertEqual(sql(m2.ouvrir(U, 'module_9_exo_204', A)), ",".join(IDS_204))
        self.assertEqual(sql(m2.ouvrir(U, 'module_27_exo_250', A)), ",".join(IDS_203))
        self.assertEqual(sql(m2.ouvrir(U, 'module_27_exo_251', A)), ",".join(IDS_204))

    def test_t2_note_serveur_multichoix_et_couverture(self):
        sql(m2.ouvrir(U, 'module_9_exo_203', A))
        self.assertIn('incomplètes', err(ct.remettre(U, 'module_9_exo_203', {k: v for k, v in juste(203, IDS_203).items() if k != "203-971035"})))
        self.assertIn('incomplètes', err(ct.remettre(U, 'module_9_exo_203', {**juste(203, IDS_203), "203-70001": []})))
        self.assertIn('incomplètes', err(ct.remettre(U, 'module_9_exo_203', {**{k: v for k, v in juste(203, IDS_203).items() if k != "203-70001"}, "203-1": ["A"]})))
        self.assertEqual(sql(ct.remettre(U, 'module_9_exo_203', {**juste(203, IDS_203), "203-971035": ["A"], "203-1": ["A"]})), '99|98|99')

    def test_t3_contournements_directs_et_score_invente(self):
        sql(m2.ouvrir(U, 'module_27_exo_251', A))
        self.assertIn('incomplètes', err(ct.direct_insert(U, 'module_27_exo_251', {"251-73001": ["A"]})))
        sql(as_user(U, f"INSERT INTO reponses_apprenants(apprenant_id,user_id,exercice_id,reponses,status) VALUES ('{A}','{U}','module_27_exo_251','{{\"251-73001\":[\"A\"]}}','draft')"))
        self.assertIn('incomplètes', err(as_user(U, "UPDATE reponses_apprenants SET status='submitted', submitted_at=now()")))
        self.assertIn('incomplètes', err(as_user(U, "UPDATE reponses_apprenants SET completed=true")))
        taxi_reset(); sql(m2.ouvrir(U, 'module_27_exo_251', A))
        sql(ct.direct_insert(U, 'module_27_exo_251', {**juste(251, IDS_204), "251-73001": ["B"]}, score=100))
        self.assertEqual(sql("SELECT score||'|'||bonnes_reponses FROM reponses_apprenants"), '99|104')

    def test_t4_corrige_edite_avant_puis_apres_remise(self):
        sql(m2.ouvrir(U, 'module_9_exo_203', A))
        sql(f"UPDATE module_editor_state SET module_data='{cours10('B')}' WHERE module_id=10")
        sql(m2.ouvrir(U, 'module_9_exo_203', A))
        self.assertEqual(sql("SELECT count(*) FROM quiz_instantanes_ouverture"), '2')
        self.assertEqual(sql(ct.remettre(U, 'module_9_exo_203', {**juste(203, IDS_203), "203-70001": ["B"]})), '100|99|99')
        avant = sql("SELECT md5(row(reponses, score)::text) FROM reponses_apprenants")
        sql(f"UPDATE module_editor_state SET module_data='{cours10('C')}' WHERE module_id=10")
        sql(m2.ouvrir(U, 'module_9_exo_203', A))
        self.assertEqual(sql("SELECT count(*) FROM quiz_instantanes_ouverture"), '2')
        self.assertEqual(sql("SELECT md5(row(reponses, score)::text) FROM reponses_apprenants"), avant)

    def test_t5_selection_incoherente_refusee_sans_fabrication(self):
        canon_fixture(inactive_nat=(70, 3))
        self.assertIn('décompte', err(m2.ouvrir(U, 'module_9_exo_203', A)))
        self.assertIn('décompte', err(m2.ouvrir(U, 'module_9_exo_204', A)))  # l'écran n'applique aucune des deux
        self.assertEqual(sql("SELECT count(*) FROM quiz_instantanes_ouverture"), '0')

    def test_t6_legacy_deux_comptes_admin_et_fin_de_module(self):
        sql(f"ALTER TABLE reponses_apprenants DISABLE TRIGGER USER; INSERT INTO reponses_apprenants(apprenant_id,user_id,exercice_id,reponses,status,submitted_at,score,created_at) VALUES ('{A}','{U}','module_9_exo_203','{{\"203-1\":[\"C\"]}}','submitted',now()-interval '30 day',40,now()-interval '30 day'); ALTER TABLE reponses_apprenants ENABLE TRIGGER USER")
        avant = sql("SELECT md5(row(reponses, score, submitted_at)::text) FROM reponses_apprenants")
        self.assertIn('antérieure', err(m2.ouvrir(U, 'module_9_exo_203', A)))
        self.assertIn('non autorisé', err(m2.ouvrir(UB, 'module_9_exo_203', A)))
        sql(m2.ouvrir(UB, 'module_9_exo_204', B))
        self.assertIn('row-level security', err(ct.direct_insert(U, 'module_9_exo_204', juste(204, IDS_204), aid=B)))
        fin = lambda uid, aid: as_user(uid, f"SELECT status FROM public.save_module_completion('{aid}', 9, true, 100, 999, 999, '[]'::jsonb)")
        self.assertIn('Nationale', err(fin(UB, B)))
        sql(m2.ouvrir(UB, 'module_9_exo_203', B))
        self.assertEqual(sql(ct.remettre(UB, 'module_9_exo_203', juste(203, IDS_203), B)), '100|99|99')
        self.assertIn('Locale', err(fin(UB, B)))
        self.assertEqual(sql(ct.remettre(UB, 'module_9_exo_204', juste(204, IDS_204), B)), '100|105|105')
        self.assertEqual(sql(fin(UB, B)), 'completed')
        sql(as_user(ADMIN, f"INSERT INTO reponses_apprenants(apprenant_id,exercice_id,reponses,status,submitted_at,score) VALUES ('{B}','module_27_exo_250','{{}}','submitted',now(),40)"))
        self.assertEqual(sql(f"SELECT md5(row(reponses, score, submitted_at)::text) FROM reponses_apprenants WHERE apprenant_id='{A}'"), avant)

def activer(*classes):
    sql("INSERT INTO quiz_instantane_exercices(module_id, exercice_id, actif, motif, active_le) VALUES " +
        ",".join(f"({m},{e},true,'test',now() - interval '1 hour')" for m, e in classes) + " ON CONFLICT DO NOTHING")

def fin(uid, aid, module):
    return as_user(uid, f"SELECT status FROM public.save_module_completion('{aid}', {module}, true, 100, 999, 999, '[]'::jsonb)")

class FcVa(unittest.TestCase):
    """29 (historique propre), 81/82 (historique = Bilan parent 4/9, comme buildFcBilanModuleFromParent)."""
    def setUp(self):
        reset(); activer((81, 100), (29, 104))

    def test_f1_fc_liste_depuis_le_parent_sans_etat_propre(self):
        self.assertEqual(sql("SELECT count(*) FROM module_editor_state WHERE module_id=81"), '0')
        self.assertEqual(sql(m2.ouvrir(U, 'module_81_exo_100', A)), '5,901002,902003')

    def test_f2_note_serveur_multichoix_couverture_et_contournements(self):
        sql(m2.ouvrir(U, 'module_81_exo_100', A))
        J = {k.replace('100-', '100-'): v for k, v in JUSTE.items()}
        self.assertIn('incomplètes', err(ct.remettre(U, 'module_81_exo_100', {"100-5": ["A"], "100-901002": ["B"]})))
        self.assertIn('incomplètes', err(ct.remettre(U, 'module_81_exo_100', {**J, "100-902003": []})))
        self.assertIn('incomplètes', err(ct.direct_insert(U, 'module_81_exo_100', {"100-5": ["A"]})))
        sql(as_user(U, f"INSERT INTO reponses_apprenants(apprenant_id,user_id,exercice_id,reponses,status) VALUES ('{A}','{U}','module_81_exo_100','{{\"100-5\":[\"A\"]}}','draft')"))
        self.assertIn('incomplètes', err(as_user(U, "UPDATE reponses_apprenants SET status='submitted', submitted_at=now()")))
        self.assertIn('incomplètes', err(as_user(U, "UPDATE reponses_apprenants SET completed=true")))
        reset(); activer((81, 100)); sql(m2.ouvrir(U, 'module_81_exo_100', A))
        sql(ct.direct_insert(U, 'module_81_exo_100', {**J, "100-901002": ["C"]}, score=100))
        self.assertEqual(sql("SELECT score||'|'||bonnes_reponses FROM reponses_apprenants"), '67|2')
        reset(); activer((81, 100)); sql(m2.ouvrir(U, 'module_81_exo_100', A))
        self.assertEqual(sql(ct.remettre(U, 'module_81_exo_100', {**J, "100-902003": ["A"]})), '67|2|3')

    def test_f3_historique_parent_absent_refuse_sans_fabrication(self):
        sql("UPDATE module_editor_state SET module_data='{\"exercices\":[{\"id\":101,\"questions\":[]}]}' WHERE module_id=4")
        self.assertIn('absent', err(m2.ouvrir(U, 'module_81_exo_100', A)))
        self.assertEqual(sql("SELECT count(*) FROM quiz_instantanes_ouverture"), '0')
        self.assertEqual(sql("SELECT count(*) FROM reponses_apprenants"), '0')

    def test_f4_autre_compte_admin_et_legacy(self):
        self.assertIn('non autorisé', err(m2.ouvrir(UB, 'module_81_exo_100', A)))
        sql(f"ALTER TABLE reponses_apprenants DISABLE TRIGGER USER; INSERT INTO reponses_apprenants(apprenant_id,user_id,exercice_id,reponses,status,submitted_at,score,created_at) VALUES ('{A}','{U}','module_81_exo_100','{{\"100-1001\":[\"C\"]}}','submitted',now()-interval '3 day',12,now()-interval '3 day'); ALTER TABLE reponses_apprenants ENABLE TRIGGER USER")
        avant = sql("SELECT md5(row(reponses, score, submitted_at)::text) FROM reponses_apprenants")
        self.assertIn('antérieure', err(m2.ouvrir(U, 'module_81_exo_100', A)))
        # 0323 : une seule matière remise ne valide plus le module FC (recensement serveur 100/102/104/106).
        self.assertIn('Réglementation Spécifique VTC', err(fin(U, A, 81)))
        legacy_fc(A, U, 81, (102, 104, 106))
        self.assertEqual(sql(fin(U, A, 81)), 'completed')
        self.assertEqual(sql("SELECT md5(row(reponses, score, submitted_at)::text) FROM reponses_apprenants WHERE exercice_id='module_81_exo_100'"), avant)
        sql(as_user(ADMIN, f"INSERT INTO reponses_apprenants(apprenant_id,exercice_id,reponses,status,submitted_at,score) VALUES ('{B}','module_81_exo_100','{{}}','submitted',now(),40)"))
        self.assertEqual(sql(f"SELECT score FROM reponses_apprenants WHERE apprenant_id='{B}'"), '40')

    def test_f5_fin_module_fc_refuse_remise_non_prouvee(self):
        sql(f"ALTER TABLE reponses_apprenants DISABLE TRIGGER USER; INSERT INTO reponses_apprenants(apprenant_id,user_id,exercice_id,reponses,status,submitted_at,score) VALUES ('{A}','{U}','module_81_exo_100','{{\"100-5\":[\"A\"]}}','submitted',now(),100); ALTER TABLE reponses_apprenants ENABLE TRIGGER USER")
        legacy_fc(A, U, 81, (102, 104, 106))
        self.assertIn('Bilan A', err(fin(U, A, 81)))
        reset(); activer((81, 100)); sql(m2.ouvrir(U, 'module_81_exo_100', A)); sql(ct.remettre(U, 'module_81_exo_100', JUSTE))
        legacy_fc(A, U, 81, (102, 104, 106))
        self.assertEqual(sql(fin(U, A, 81)), 'completed')

    def test_f6_source_editee_apres_remise_note_figee(self):
        sql(m2.ouvrir(U, 'module_81_exo_100', A)); sql(ct.remettre(U, 'module_81_exo_100', JUSTE))
        avant = sql("SELECT md5(row(reponses, score)::text) FROM reponses_apprenants")
        sql(f"UPDATE module_editor_state SET module_data='{cours('A')}' WHERE module_id=2")
        self.assertEqual(sql("SELECT md5(row(reponses, score)::text) FROM reponses_apprenants"), avant)

    def test_f7_va_historique_propre(self):
        c = json.loads(cours().replace("''", "'")); c["exercices"].append({"id": 7, "actif": True, "questions": [qq(1, "AC", "Sept un"), qq(2, "B")]})
        b29 = {"exercices": [{"id": 104, "titre": "Bilan VA", "actif": True, "questions": [{"id": 12, "enonce": "sept un"}]}]}
        sql("UPDATE module_editor_state SET module_data='%s' WHERE module_id=2" % json.dumps(c).replace("'", "''"))
        sql("INSERT INTO module_editor_state(module_id, module_data) VALUES (29, '%s')" % json.dumps(b29).replace("'", "''"))
        self.assertEqual(sql(m2.ouvrir(U, 'module_29_exo_104', A)), '12,907002')
        self.assertEqual(sql(ct.remettre(U, 'module_29_exo_104', {"104-12": ["C", "A"], "104-907002": ["A"]})), '50|1|2')

def legacy_fc(aid, uid, module, exos, quand="now()-interval '3 day'"):
    sql("ALTER TABLE reponses_apprenants DISABLE TRIGGER USER; INSERT INTO reponses_apprenants(apprenant_id,user_id,exercice_id,reponses,status,submitted_at,score,created_at) VALUES "
        + ",".join(f"('{aid}','{uid}','module_{module}_exo_{e}','{{\"{e}-1\":[\"A\"]}}','submitted',{quand},50,{quand})" for e in exos)
        + "; ALTER TABLE reponses_apprenants ENABLE TRIGGER USER")

J104 = None
def juste104():
    global J104
    if J104 is None:
        J104 = json.loads(sql("SELECT jsonb_object_agg('104-'||question_id, corrige) FROM bilan_code_reference_questions WHERE module_id=82 AND exercice_id=104"))
    return dict(J104)

def etat(aid, uid, module):
    return as_user(uid, f"SELECT coalesce(questions_requises,0)||'|'||coalesce(questions_prouvees,0)||'|'||coalesce(preuve_complete::text,'null')||'|'||status_effectif FROM public.etat_completion_modules('{aid}') WHERE module_id={module}")

class FcCodeEtFin(unittest.TestCase):
    """0323 : 82/104 depuis la référence versionnée du code ; fin de module 81/82 recensée par le serveur."""
    def setUp(self):
        reset(); activer((82, 104), (81, 100))

    def test_c1_liste_82_104_issue_du_code(self):
        self.assertEqual(sql("SELECT count(*)||'|'||min(question_id::int)||'|'||max(question_id::int) FROM bilan_code_reference_questions WHERE module_id=82 AND exercice_id=104"), '66|1|66')
        self.assertEqual(sql(m2.ouvrir(U, 'module_82_exo_104', A)), ",".join(str(i) for i in range(1, 67)))
        self.assertEqual(sql("SELECT count(*) FROM bilan_code_reference_questions WHERE jsonb_array_length(corrige)=0"), '0')
        self.assertGreater(int(sql("SELECT count(*) FROM bilan_code_reference_questions WHERE jsonb_array_length(corrige)>1")), 0)

    def test_c2_note_serveur_couverture_et_contournements(self):
        sql(m2.ouvrir(U, 'module_82_exo_104', A))
        j = juste104()
        multi = next(k for k, v in j.items() if len(v) > 1)
        self.assertIn('incomplètes', err(ct.remettre(U, 'module_82_exo_104', {k: v for k, v in j.items() if k != '104-66'})))
        self.assertIn('incomplètes', err(ct.remettre(U, 'module_82_exo_104', {**j, '104-1': []})))
        self.assertIn('incomplètes', err(ct.direct_insert(U, 'module_82_exo_104', {'104-1': ['A']})))
        sql(as_user(U, f"INSERT INTO reponses_apprenants(apprenant_id,user_id,exercice_id,reponses,status) VALUES ('{A}','{U}','module_82_exo_104','{{\"104-1\":[\"A\"]}}','draft')"))
        self.assertIn('incomplètes', err(as_user(U, "UPDATE reponses_apprenants SET status='submitted', submitted_at=now()")))
        self.assertIn('incomplètes', err(as_user(U, "UPDATE reponses_apprenants SET completed=true")))
        reset(); activer((82, 104)); sql(m2.ouvrir(U, 'module_82_exo_104', A))
        faux = {**j, multi: j[multi][:1]}
        sql(ct.direct_insert(U, 'module_82_exo_104', json.loads(json.dumps(faux)), score=100))
        self.assertEqual(sql("SELECT score||'|'||bonnes_reponses FROM reponses_apprenants"), f"{round(65*100/66)}|65")
        reset(); activer((82, 104)); sql(m2.ouvrir(U, 'module_82_exo_104', A))
        self.assertEqual(sql(ct.remettre(U, 'module_82_exo_104', j)), '100|66|66')

    def test_c3_contenu_concurrent_refuse_sans_fabrication(self):
        sql("INSERT INTO module_editor_state(module_id, module_data) VALUES (9, '{\"exercices\":[{\"id\":104,\"questions\":[]}]}')")
        self.assertIn('concurrent', err(m2.ouvrir(U, 'module_82_exo_104', A)))
        sql("DELETE FROM module_editor_state WHERE module_id=9; INSERT INTO module_editor_state(module_id, module_data) VALUES (82, '{}')")
        self.assertIn('concurrent', err(m2.ouvrir(U, 'module_82_exo_104', A)))
        self.assertEqual(sql("SELECT count(*) FROM quiz_instantanes_ouverture"), '0')
        self.assertIn('immuable', err("UPDATE bilan_code_reference_questions SET enonce='x' WHERE ord=1"))
        self.assertIn('immuable', err("DELETE FROM bilan_code_reference_questions WHERE ord=1"))

    def test_c4_fin_82_recensee_serveur_details_et_score_ignores(self):
        e = err(as_user(U, f"SELECT status FROM public.save_module_completion('{A}', 82, true, 100, 999, 999, '[{{\"exerciceId\":\"100\",\"questionId\":\"1\",\"reponseEleve\":[\"A\"]}}]'::jsonb)"))
        for t in ('T3P', 'Sécurité Routière', 'Réglementation Nationale', 'Réglementation Locale', 'Développement Commercial'):
            self.assertIn(t, e)
        legacy_fc(A, U, 82, (100, 102, 203, 204))
        self.assertIn('Développement Commercial', err(fin(U, A, 82)))
        self.assertEqual(sql(f"SELECT count(*) FROM apprenant_module_completion WHERE apprenant_id='{A}'"), '0')
        sql(m2.ouvrir(U, 'module_82_exo_104', A)); sql(ct.remettre(U, 'module_82_exo_104', juste104()))
        self.assertEqual(sql(fin(U, A, 82)), 'completed')

    def test_c5_matiere_desactivee_non_exigee_et_parent_inchange(self):
        b = json.loads(bilan().replace("''", "'")); b["exercices"].append({"id": 106, "actif": False, "questions": []})
        sql("UPDATE module_editor_state SET module_data='%s' WHERE module_id=4" % json.dumps(b).replace("'", "''"))
        legacy_fc(A, U, 81, (100, 102, 104))
        self.assertEqual(sql(fin(U, A, 81)), 'completed')

    def test_c6_deux_comptes_et_module_deja_valide_intact(self):
        legacy_fc(B, UB, 81, (100, 102, 104, 106))
        self.assertIn('Bilan A', err(fin(U, A, 81)))
        sql(f"ALTER TABLE apprenant_module_completion DISABLE TRIGGER USER; INSERT INTO apprenant_module_completion(apprenant_id,module_id,status,progress,completed_at,details) VALUES ('{A}',82,'completed',100,now()-interval '10 day','[]'); ALTER TABLE apprenant_module_completion ENABLE TRIGGER USER")
        avant = sql(f"SELECT md5(row(status,progress,completed_at,details)::text) FROM apprenant_module_completion WHERE apprenant_id='{A}' AND module_id=82")
        self.assertEqual(sql(fin(U, A, 82)), 'completed')
        self.assertEqual(sql(f"SELECT md5(row(status,progress,completed_at,details)::text) FROM apprenant_module_completion WHERE apprenant_id='{A}' AND module_id=82"), avant)
        self.assertEqual(sql(etat(A, U, 82)).split('|')[3], 'completed')

    def test_c7_verdict_lu_crm_admin_eleve(self):
        sql(f"ALTER TABLE apprenant_module_completion DISABLE TRIGGER USER; INSERT INTO apprenant_module_completion(apprenant_id,module_id,status,progress,details) VALUES ('{A}',81,'in_progress',100,'[]'); ALTER TABLE apprenant_module_completion ENABLE TRIGGER USER")
        legacy_fc(A, U, 81, (100, 102))
        self.assertEqual(sql(etat(A, U, 81)), '4|2|false|in_progress')
        self.assertEqual(sql(etat(A, ADMIN, 81)), '4|2|false|in_progress')
        self.assertEqual(sql(etat(A, UB, 81)), '')
        legacy_fc(A, U, 81, (104, 106))
        self.assertEqual(sql(etat(A, U, 81)), '4|4|true|in_progress')
        # remise postérieure à l'instantané mais incomplète (écrite hors garde) : jamais comptée
        sql("ALTER TABLE reponses_apprenants DISABLE TRIGGER USER; DELETE FROM reponses_apprenants WHERE exercice_id='module_81_exo_100'; ALTER TABLE reponses_apprenants ENABLE TRIGGER USER")
        sql(m2.ouvrir(U, 'module_81_exo_100', A))
        legacy_fc(A, U, 81, (100,), "now()+interval '1 minute'")
        self.assertEqual(sql(etat(A, U, 81)), '4|3|false|in_progress')
        sql("ALTER TABLE reponses_apprenants DISABLE TRIGGER USER; DELETE FROM reponses_apprenants WHERE exercice_id='module_81_exo_100'; ALTER TABLE reponses_apprenants ENABLE TRIGGER USER")
        sql(ct.remettre(U, 'module_81_exo_100', JUSTE))
        self.assertEqual(sql(etat(A, U, 81)), '4|4|true|in_progress')

class Parite(unittest.TestCase):
    def test_parite_avec_le_client(self):
        if not all((PARITE / f'm{m}.json').exists() for m in (2, 4, 9, 10)):
            self.skipTest('copies de contenu absentes')
        attendu = json.loads(subprocess.check_output(['bun', str(base.ROOT / 'src/test/bilan_projection_client_reference.ts'), str(PARITE)], cwd=base.ROOT, text=True))
        sql("DELETE FROM module_editor_state")
        if (PARITE / 'canon.json').exists():
            sql("DELETE FROM quiz_questions")
            rows = json.loads((PARITE / 'canon.json').read_text())
            vals = ",".join("('%s','%s',%d,%d,%d,'%s','%s',%s)" % (r['question_id'], r['quiz_id'], r['section_id'], r['legacy_question_id'], r['position'],
                            (r['enonce'] or '').replace("'", "''"), json.dumps(r['choix'], ensure_ascii=False).replace("'", "''"), 'true' if r['active'] else 'false') for r in rows)
            subprocess.run(['psql', '-X', '-q', '-h', base.TEMP, '-p', base.PORT, '-U', 'lovable', '-d', 't', '-v', 'ON_ERROR_STOP=1'],
                           input=f"INSERT INTO quiz_questions(question_id,quiz_id,section_id,legacy_question_id,position,enonce,choix,active) VALUES {vals};", text=True, check=True)
        for m in (2, 4, 9, 10, 27, 29):
            if not (PARITE / f'm{m}.json').exists(): continue
            md = json.dumps(json.loads((PARITE / f'm{m}.json').read_text())['module_data'], ensure_ascii=False).replace("'", "''")
            subprocess.run(['psql', '-X', '-q', '-h', base.TEMP, '-p', base.PORT, '-U', 'lovable', '-d', 't', '-v', 'ON_ERROR_STOP=1'],
                           input=f"INSERT INTO module_editor_state(module_id, module_data) VALUES ({m}, '{md}');", text=True, check=True)
        for cle, valeur in attendu.items():
            if valeur == 'ABSENT':  # exercice supprimé à l'écran (29/103, 29/105) : jamais configuré
                self.assertEqual(sql(f"SELECT count(*) FROM bilan_projection_sources WHERE module_bilan={cle.split('/')[0]} AND exercice_id={cle.split('/')[1]}"), '0'); continue
            mb, ex = cle.split('/')
            if cle == '82/104':  # référence versionnée du code : IDs, ordre, corrigés et énoncés exacts
                obtenu = sql("SELECT string_agg(question_id||':'||(SELECT coalesce(string_agg(x,'' ORDER BY x),'') FROM jsonb_array_elements_text(corrige) x)||':'||md5(enonce||chr(30)||(SELECT coalesce(string_agg((c->>'lettre')||'='||(c->>'texte'), chr(31) ORDER BY o),'') FROM jsonb_array_elements(choix) WITH ORDINALITY t(c,o))), '|' ORDER BY ord) FROM bilan_code_reference_questions WHERE module_id=82 AND exercice_id=104")
                self.assertEqual(obtenu, valeur, cle); continue
            obtenu = sql(f"SELECT string_agg(question_id||':'||(SELECT coalesce(string_agg(x,'' ORDER BY x),'') FROM jsonb_array_elements_text(corrige) x), '|' ORDER BY ord) FROM bilan_projection_questions({mb},{ex})")
            self.assertEqual(obtenu, valeur, cle)
        print(f"\nParité exacte serveur = client sur {len(attendu)} matières")

def main():
    subprocess.run(base.AS_USER + ['initdb', '-D', base.DATA, '-A', 'trust', '--no-locale', '-U', 'lovable'], check=True, stdout=subprocess.DEVNULL)
    subprocess.run(base.AS_USER + ['pg_ctl', '-D', base.DATA, '-l', base.TEMP + '/pg.log', '-o', f'-k {base.TEMP} -p {base.PORT} -h ""', '-w', 'start'], check=True, stdout=subprocess.DEVNULL)
    try:
        subprocess.check_call(['psql', '-X', '-q', '-h', base.TEMP, '-p', base.PORT, '-U', 'lovable', '-d', 'postgres', '-c', "CREATE DATABASE t ENCODING 'UTF8' LC_COLLATE 'C.UTF-8' LC_CTYPE 'C.UTF-8' TEMPLATE template0"])
        sql(base.STUBS); sql(v1.EXTRA); sql(ct.EXTRA)
        for f in ('fn_has_role.sql', 'fn_est_proprietaire_apprenant.sql', 'fn_is_current_user_apprenant.sql', 'fn_est_compte_test.sql'):
            sql((ct.FIX / f).read_text())
        sql(base.POL)
        for m in (base.MIG, base.MIG2, base.MIG3, m2.CAND):
            sql(m.read_text())
        sql("DROP POLICY r_sel ON reponses_apprenants; GRANT SELECT, INSERT, UPDATE, DELETE ON reponses_apprenants TO anon, authenticated, service_role;")
        sql(ct.LIVE.read_text())
        sql(ct.CAND.read_text())
        sql("CREATE TABLE IF NOT EXISTS public.quiz_question_bindings(id uuid DEFAULT gen_random_uuid(), quiz_id text, module_id int, exercise_id bigint, section_id bigint, created_at timestamptz DEFAULT now());"
            "CREATE TABLE IF NOT EXISTS public.quiz_questions(question_id uuid DEFAULT gen_random_uuid(), quiz_id text, section_id bigint, legacy_question_id bigint, position int, enonce text, choix jsonb, active boolean, updated_at timestamptz DEFAULT now());"
            "GRANT SELECT ON quiz_questions, quiz_question_bindings TO authenticated;")
        sql(BANQUE.read_text().split("INSERT INTO public.quiz_instantane_exercices", 1)[0])
        sql(SOURCES.read_text())
        sql(CAND.read_text().split("INSERT INTO public.quiz_instantane_exercices", 1)[0])
        sql(TAXI.read_text())
        sql(FCVA.read_text())
        # etat_completion_modules réel (lecture CRM/admin/élève) et ses aides, copiés du catalogue réel.
        sql("CREATE TABLE IF NOT EXISTS public.module_completion_validations_admin(apprenant_id uuid, module_id int, preuves jsonb);"
            "CREATE TABLE IF NOT EXISTS public.reponses_apprenants_journal(apprenant_id uuid, exercice_id text, cle text, valeur jsonb, server_at timestamptz, client_at timestamptz);"
            "GRANT SELECT ON module_completion_validations_admin, reponses_apprenants_journal TO authenticated;")
        for fn in ('historique_obligations_modules', 'obligations_non_datees_anterieures', 'etat_completion_modules'):
            d = subprocess.check_output(['psql', '-X', '-At', '-c', f"select pg_get_functiondef('public.{fn}'::regproc)"], text=True).strip() if os.environ.get('PGHOST') else None
            if d: sql("SET check_function_bodies=off; " + d + ";")
        sql(FCFIN.read_text()); sql(FC104.read_text())
        sql(f"INSERT INTO apprenants VALUES ('{A}','{U}'),('{B}','{UB}'); INSERT INTO user_roles VALUES ('{ADMIN}','admin');")
        suite = unittest.TestSuite([unittest.TestLoader().loadTestsFromTestCase(c) for c in (Bilan, TaxiCanon, FcVa, FcCodeEtFin, Parite)])
        r = unittest.TextTestRunner(verbosity=2).run(suite)
        return 0 if r.wasSuccessful() else 1
    finally:
        subprocess.run(base.AS_USER + ['pg_ctl', '-D', base.DATA, '-m', 'immediate', 'stop'], stdout=subprocess.DEVNULL)

if __name__ == '__main__':
    raise SystemExit(main())
