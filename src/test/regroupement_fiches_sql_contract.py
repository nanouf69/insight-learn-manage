"""Contrat du regroupement manuel de fiches existantes, sur PostgreSQL JETABLE uniquement.

Réutilise le banc des inscriptions multiples (tables recopiées du catalogue réel en lecture seule),
ajoute le déclencheur réel d'envoi automatique des accès (réseau remplacé par un compteur) puis applique
la migration candidate DEUX fois. Aucune écriture réelle, aucun e-mail.
Usage : python3 src/test/regroupement_fiches_sql_contract.py
"""
import pathlib, re, subprocess, sys, threading, unittest
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import multi_inscriptions_sql_contract as base
from multi_inscriptions_sql_contract import sql, err, as_user, ADMIN, S1

MIGRATION = base.ROOT / 'docs/sql-revue/2026-12-24-regroupement-fiches.sql'
IDENTITE = base.ROOT / 'docs/sql-revue/2026-12-24-identite-fiche-principale.sql'
FUSION = base.ROOT / 'docs/sql-revue/2026-12-29-fusion-deux-comptes.sql'
ORTHO = base.ROOT / 'docs/sql-revue/2026-12-29-fusion-orthographe-attestation.sql'
val = sql
def a(n): return f'a1a1a1a1-0000-4000-8000-{n:012d}'
def u(n): return f'b1b1b1b1-0000-4000-8000-{n:012d}'
def op(n): return f'f1f1f1f1-0000-4000-8000-{n:012d}'
A1, A2, B1, B2, C1, C2, H1, H2, H3, D1, D2, E1, E2, F1, F2 = [a(i) for i in range(1, 16)]
UA, UC1, UC2, UH = u(1), u(2), u(3), u(4)
FICHES = [
  # id, nom, prenom, email, telephone, compte, formation, naissance
  (A1, 'ADDAD', 'Mounir', 'm.addad@example.test', '06 11 22 33 44', UA, 'vtc-elearning', None),
  (A2, 'Addad', 'MOUNIR', ' M.Addad@example.test', '+33 6 11 22 33 44', None, 'continue-vtc', None),
  (B1, 'SANSCOMPTE', 'Élodie', 'sc@example.test', '0622334455', None, 'taxi', '1990-05-01'),
  (B2, 'Sanscompte', 'elodie', 'sc@example.test', '06.22.33.44.55', None, 'vtc', '1990-05-01'),
  (C1, 'DEUXCOMPTES', 'Ali', 'dc@example.test', '0633445566', UC1, 'taxi', None),
  (C2, 'Deuxcomptes', 'ALI', 'dc@example.test', '0633445566', UC2, 'vtc', None),
  (H1, 'MARTIN', 'Paul', 'paul.un@example.test', '0644556677', UH, 'vtc', None),
  (H2, 'Martin', 'PAUL', 'paul.deux@example.test', '0655667788', None, 'taxi', None),
  (H3, 'martin', 'paul', None, None, None, 'taxi', None),
  (D1, 'DOUBLON', 'Sam', 'sam@example.test', '0666778899', None, 'vtc', None),
  (D2, 'Doublon', 'SAM', 'sam@example.test', '0666778899', None, 'VTC', None),
  (E1, 'PERE', 'Jean', None, '0677889900', None, 'vtc', '1960-01-01'),
  (E2, 'Pere', 'JEAN', None, '0677889900', None, 'taxi', '1992-03-03'),
  (F1, 'BENALI', 'Karim', 'kb@example.test', '0688990011', None, 'vtc', None),
  (F2, 'BENALY', 'Karim', 'kb@example.test', '0688990011', None, 'taxi', None),
]
def q(v): return 'NULL' if v is None else "'" + v.replace("'", "''") + "'"
def admin(x): return as_user(ADMIN, x)
def rattacher(n, p, r, compte=None, conf='{}', uid=ADMIN):
    return as_user(uid, f"SELECT public.rattacher_fiches_existantes('{op(n)}','{p}','{r}',{q(compte)},'{conf}'::text[])")
def empreinte(sans_lien=True):
    moins = "- 'updated_at'" + (" - 'dossier_principal_id' - 'nom' - 'prenom' - 'civilite'" if sans_lien else '')
    return val(f"SELECT md5(string_agg((to_jsonb(x) {moins})::text, '|' ORDER BY id)) FROM apprenants x")
def identites(r): return val(f"SELECT string_agg(coalesce(civilite,'-')||' '||prenom||' '||nom, ' / ' ORDER BY created_at, id) FROM apprenants WHERE id='{r}' OR dossier_principal_id='{r}'")
def groupe(r): return val(f"SELECT count(*) FROM apprenants WHERE id='{r}' OR dossier_principal_id='{r}'")

def build():
    base.build()
    sql("""CREATE SCHEMA net; CREATE TABLE net.appels(body jsonb);
           CREATE FUNCTION net.http_post(url text, headers jsonb, body jsonb) RETURNS bigint LANGUAGE sql AS $$ INSERT INTO net.appels VALUES (body) RETURNING 1::bigint $$;""")
    sql(re.sub(r"Bearer [^']+", 'Bearer x', base.fn('verifier_acces_apres_modification_apprenant')))
    sql("CREATE TRIGGER trg_zz_acces_auto_apres_modification AFTER UPDATE ON public.apprenants FOR EACH ROW EXECUTE FUNCTION verifier_acces_apres_modification_apprenant()")
    for (i, nom, prenom, email, tel, compte, formation, naissance) in FICHES:
        sql(f"""INSERT INTO apprenants(id, nom, prenom, email, telephone, auth_user_id, statut, formation_choisie, date_debut_formation, date_fin_formation, date_naissance)
                VALUES ('{i}',{q(nom)},{q(prenom)},{q(email)},{q(tel)},{q(compte)},'inscrit',{q(formation)},'2026-01-01','2099-12-31',{q(naissance)})""")
    # le déclencheur d'envoi réagit bien à une modification ordinaire d'une fiche sans compte (témoin)
    sql(f"UPDATE apprenants SET ville='Lyon' WHERE id='{B1}'")
    assert val("SELECT count(*) FROM net.appels") == '1', 'témoin : le déclencheur réel doit réagir'
    sql("DELETE FROM net.appels")
    # A2 a déjà une seconde formation (ajoutée par le parcours existant) : groupe de deux dossiers
    sql(admin(f"""SELECT public.ajouter_inscription_formation('{op(900)}','{A2}','{{"formation_choisie":"continue-taxi","statut":"inscrit","session_id":"{S1}","date_debut_formation":"2027-01-12","date_fin_formation":"2027-01-13"}}'::jsonb)"""))
    sql("DELETE FROM net.appels")
    sql(MIGRATION.read_text()); sql(MIGRATION.read_text())
    sql(IDENTITE.read_text()); sql(IDENTITE.read_text())
    sql(FUSION.read_text()); sql(FUSION.read_text())
    fusion = ORTHO.read_text(); fusion = fusion[fusion.index('CREATE OR REPLACE FUNCTION public.rattacher_fiches_existantes'):]
    sql(fusion); sql(fusion)
    assert val("SELECT count(*) FROM rattachements_dossiers") == '0'
    print('[t] migration appliquée deux fois ; garde d\'envoi posée :',
          'app.regroupement_sans_envoi' in val("SELECT prosrc FROM pg_proc WHERE proname='verifier_acces_apres_modification_apprenant'"))

class Contrat(unittest.TestCase):
    def test_01_non_admin_et_anonyme_refuses(self):
        for uid in (UA, UH):
            self.assertIn('42501', err(rattacher(1, A1, A2, UA, uid=uid)))
            self.assertIn('42501', err(as_user(uid, f"SELECT public.apercu_regroupement_fiches('{A1}','{A2}')")))
            self.assertIn('42501', err(as_user(uid, f"SELECT * FROM public.rechercher_fiches_a_regrouper('{A1}')")))
            self.assertIn('42501', err(as_user(uid, f"SELECT public.delier_fiches_regroupees(gen_random_uuid(),'essai')")))
            self.assertIn('permission denied', err(as_user(uid, f"SELECT public.regroupement_apercu_interne('{A1}','{A2}')")))
        self.assertIn('permission denied', err(f"SET ROLE anon; SELECT public.rattacher_fiches_existantes(gen_random_uuid(),'{A1}','{A2}',NULL,'{{}}')"))
        self.assertEqual(groupe(A1), '1')

    def test_02_recherche_normalisee_et_suggestions(self):
        r = val(admin(f"SELECT id||'|'||meme_nom||meme_email||meme_telephone FROM public.rechercher_fiches_a_regrouper('{A1}')"))
        self.assertIn(f'{A2}|truetruetrue', r)   # casse, espaces et format du téléphone différents
        self.assertEqual(val(admin(f"SELECT count(*) FROM public.rechercher_fiches_a_regrouper('{A1}') WHERE nom ILIKE 'martin'")), '0')
        self.assertEqual(val(admin(f"SELECT string_agg(id::text, ',' ORDER BY id) FROM public.rechercher_fiches_a_regrouper('{A1}','0633 44 deuxcomptes')")), f'{C1},{C2}')
        self.assertEqual(val(admin(f"SELECT count(*) FROM public.rechercher_fiches_a_regrouper('{B1}','elodie sanscompte')")), '1')
        # un homonyme est seulement SUGGÉRÉ, jamais regroupé d'office
        self.assertEqual(val(admin(f"SELECT count(*) FROM public.rechercher_fiches_a_regrouper('{H1}') WHERE meme_nom AND NOT meme_email AND NOT meme_telephone")), '2')

    def test_03_apercu_cote_a_cote_sans_ecriture(self):
        e = empreinte(False)
        r = val(admin(f"SELECT (x->'blocages')::text||'~'||(x->'comptes')::text||'~'||jsonb_array_length(x->'fiches')||'~'||jsonb_array_length(x->'fiches'->1->'dossiers')||'~'||(x->'preuves')::text FROM public.apercu_regroupement_fiches('{A1}','{A2}') x"))
        self.assertTrue(r.startswith('[]~'), r); self.assertIn(UA, r); self.assertIn('"cote": "principal"', r)
        self.assertIn('~2~2~', r); self.assertIn('"email": true', r); self.assertIn('"telephone": true', r)
        self.assertEqual(empreinte(False), e)

    def test_04_homonymes_et_identites_douteuses_bloques(self):
        e = empreinte(False)
        self.assertIn('P0651', err(rattacher(40, H1, H2, UH)))     # même nom, e-mail et téléphone différents
        self.assertIn('P0651', err(rattacher(41, H1, H3, UH)))     # même nom, aucune autre preuve
        self.assertIn('P0651', err(rattacher(42, E1, E2)))         # même nom et téléphone, naissances différentes
        self.assertIn('P0650', err(rattacher(43, A1, A1, UA)))
        self.assertIn('P0650', err(rattacher(44, A1, 'a1a1a1a1-0000-4000-8000-0000000000ff', UA)))
        sql(f"UPDATE apprenants SET email='autre@example.test' WHERE id='{H2}'; UPDATE apprenants SET telephone='0644556677' WHERE id='{H2}'")
        self.assertIn('P0654', err(rattacher(45, H1, H2, UH)))     # deux adresses : confirmation obligatoire
        sql(f"UPDATE apprenants SET email='paul.deux@example.test', telephone='0655667788' WHERE id='{H2}'; DELETE FROM net.appels")
        self.assertEqual(empreinte(False), e)

    def test_05_deux_comptes_choix_explicite_puis_retour_exact(self):
        e0 = empreinte(False)
        self.assertIn('P0654', err(rattacher(50, C1, C2, UC1)))                              # confirmation manquante
        self.assertIn('P0655', err(rattacher(50, C1, C2, None, conf='{deux_comptes}')))      # aucun compte désigné
        self.assertIn('P0655', err(rattacher(50, C1, C2, UA, conf='{deux_comptes}')))        # compte d'une autre personne
        self.assertEqual(empreinte(False), e0)
        # le compte conservé peut être celui de la fiche rattachée
        self.assertIn('"etat": "regroupe"', val(rattacher(51, C1, C2, UC2, conf='{deux_comptes}')))
        self.assertEqual(val(f"SELECT string_agg(coalesce(auth_user_id::text,'-'), ',' ORDER BY id) FROM apprenants WHERE id IN ('{C1}','{C2}')"), f'-,{UC2}')
        self.assertEqual(val(as_user(UC2, "SELECT count(*) FROM public.mes_formations()")), '2')
        self.assertEqual(val(as_user(UC1, "SELECT count(*) FROM apprenants")), '0')
        rid = val(f"SELECT id FROM rattachements_dossiers WHERE racine_rattachee='{C2}' AND actif")
        self.assertIn('"etat": "delie"', val(admin(f"SELECT public.delier_fiches_regroupees('{rid}','essai')")))
        self.assertEqual(val(f"SELECT string_agg(auth_user_id::text||coalesce(dossier_principal_id::text,'-'), ',' ORDER BY id) FROM apprenants WHERE id IN ('{C1}','{C2}')"), f'{UC1}-,{UC2}-')

    def test_05b_deux_comptes_deux_adresses_prenom_mal_ecrit(self):
        # même adresse seule (alerte « même adresse e-mail ») : fusion possible, jamais sans confirmation
        m1, m2 = a(53), a(54)
        for i, nom, tel in ((m1, 'MEMEMAIL', '0699000021'), (m2, 'AUTRENOM', '0699000022')):
            sql(f"INSERT INTO apprenants(id,nom,prenom,email,telephone,statut) VALUES ('{i}','{nom}','Alex','meme@example.test','{tel}','inscrit')")
        self.assertIn('P0654', err(rattacher(54, m1, m2)))
        self.assertIn('"etat": "regroupe"', val(rattacher(54, m1, m2, conf='{nom_different,doublon_inscription}')))
        sql("DELETE FROM net.appels")
        g1, g2, g3, v1, v2 = a(50), a(51), a(52), u(50), u(51)
        for i, prenom, mail, compte in ((g1, 'Haythem', 'haythem@example.test', v1), (g2, 'hayhem', 'haithem@example.test', v2), (g3, 'Samir', 'samir@example.test', None)):
            sql(f"INSERT INTO apprenants(id,nom,prenom,email,telephone,auth_user_id,statut,formation_choisie) VALUES ('{i}','FICTIF','{prenom}','{mail}','0699000011',{q(compte)},'inscrit','continue-vtc')")
        sql(f"DELETE FROM net.appels; UPDATE apprenants SET date_debut_formation='2026-12-23' WHERE id='{g2}'; DELETE FROM net.appels")
        self.assertIn('P0651', err(rattacher(52, g1, g3, v1, conf='{nom_different,email_different}')))   # un frère : refusé
        self.assertIn('P0654', err(rattacher(53, g1, g2, v1, conf='{nom_different,deux_comptes}')))
        conf = '{nom_different,email_different,deux_comptes}'
        self.assertIn('"etat": "regroupe"', val(rattacher(53, g1, g2, v1, conf=conf)))
        self.assertIn('deja_regroupe', val(rattacher(53, g1, g2, v1, conf=conf)))
        self.assertEqual(val(f"SELECT string_agg(prenom||'|'||email||'|'||coalesce(auth_user_id::text,'-'), ' ' ORDER BY id) FROM apprenants WHERE id IN ('{g1}','{g2}')"),
                         f'Haythem|haythem@example.test|{v1} Haythem|haythem@example.test|-')
        self.assertEqual(val("SELECT count(*) FROM net.appels"), '0')
        rid = val(f"SELECT id FROM rattachements_dossiers WHERE racine_rattachee='{g2}' AND actif")
        self.assertIn('"etat": "delie"', val(admin(f"SELECT public.delier_fiches_regroupees('{rid}','essai')")))
        self.assertEqual(val("SELECT count(*) FROM net.appels"), '0')
        self.assertEqual(val(f"SELECT string_agg(prenom||'|'||email||'|'||auth_user_id, ' ' ORDER BY id) FROM apprenants WHERE id IN ('{g1}','{g2}')"),
                         f'Haythem|haythem@example.test|{v1} hayhem|haithem@example.test|{v2}')
        sans_maj = "SELECT count(*) FROM apprenants WHERE dossier_principal_id IN ('%s','%s')" % (g1, g2)
        self.assertEqual(val(sans_maj), '0')

    def test_05c_orthographe_de_l_autre_fiche_puis_retour_exact(self):
        i1, i2, e = identites(F1), identites(F2), empreinte(False)
        sql("DELETE FROM net.appels")
        self.assertIn('regroupe', val(rattacher(57, F1, F2, None, '{nom_different,orthographe_rattachee}')))
        self.assertEqual(val(f"SELECT string_agg(DISTINCT prenom||' '||nom, ',') FROM apprenants WHERE id IN ('{F1}','{F2}')"), 'Karim BENALY')
        self.assertEqual(val("SELECT count(*) FROM net.appels"), '0')
        rid = val(f"SELECT id FROM rattachements_dossiers WHERE operation_id='{op(57)}'")
        self.assertIn('"etat": "delie"', val(admin(f"SELECT public.delier_fiches_regroupees('{rid}','essai')")))
        self.assertEqual((identites(F1), identites(F2), empreinte(False)), (i1, i2, e))

    def test_06_doublon_exact_et_nom_different_demandent_confirmation(self):
        self.assertIn('P0654', err(rattacher(60, D1, D2)))
        self.assertIn('P0654', err(rattacher(60, D1, D2, conf='{nom_different}')))
        self.assertIn('"etat": "regroupe"', val(rattacher(60, D1, D2, conf='{doublon_inscription}')))
        # les deux inscriptions identiques restent deux dossiers distincts : rien de fusionné ni d'écrasé
        self.assertEqual(val(f"SELECT count(*)||'|'||count(DISTINCT id) FROM apprenants WHERE (id='{D1}' OR dossier_principal_id='{D1}') AND lower(formation_choisie)='vtc'"), '2|2')
        self.assertIn('P0654', err(rattacher(61, F1, F2)))
        self.assertIn('"etat": "regroupe"', val(rattacher(61, F1, F2, conf='{nom_different}')))
        # la fiche principale choisie fait foi ; le nom d'origine de la fiche rattachée reste au journal
        self.assertEqual(val(f"SELECT nom FROM apprenants WHERE id='{F2}'"), 'BENALI')
        self.assertEqual(val(f"SELECT dossiers->0->>'nom' FROM rattachements_dossiers WHERE racine_rattachee='{F2}' AND actif"), 'BENALY')

    def test_07_compte_change_depuis_la_comparaison(self):
        self.assertIn('P0655', err(rattacher(70, A1, A2, None)))
        self.assertIn('P0655', err(rattacher(70, A1, A2, UC1)))
        self.assertEqual(groupe(A1), '1')

    def test_08_fiche_avec_compte_et_fiche_sans_compte_trois_dossiers(self):
        sql(f"UPDATE apprenants SET civilite='Monsieur' WHERE id='{A1}'; DELETE FROM net.appels")
        Contrat.a_avant = val(f"SELECT md5(string_agg((to_jsonb(x) - 'updated_at')::text, '|' ORDER BY id)) FROM apprenants x WHERE id IN ('{A1}','{A2}') OR dossier_principal_id='{A2}'")
        avant = empreinte(); sessions = val("SELECT md5(string_agg(to_jsonb(s)::text,'|' ORDER BY id)) FROM session_apprenants s")
        r = val(rattacher(80, A1, A2, UA)); self.assertIn('"etat": "regroupe"', r); self.assertIn('"dossiers": 2', r)
        self.assertEqual(groupe(A1), '3')
        self.assertEqual(empreinte(), avant)                       # formations, dates, comptes, contacts : inchangés
        # identité : celle de la fiche principale sur les trois dossiers ; originaux gardés et tracés
        self.assertEqual(identites(A1), 'Monsieur Mounir ADDAD / Monsieur Mounir ADDAD / Monsieur Mounir ADDAD')
        self.assertEqual(val(f"SELECT string_agg(e->>'prenom'||' '||(e->>'nom'), ',' ORDER BY e->>'id') FROM rattachements_dossiers r, jsonb_array_elements(r.dossiers) e WHERE racine_rattachee='{A2}' AND actif"), 'MOUNIR Addad,MOUNIR Addad')
        self.assertEqual(val("SELECT count(*) FROM audit_journal WHERE operation='identite.alignement_fiche_principale' AND avant->>'nom'='Addad'"), '2')
        self.assertEqual(val("SELECT md5(string_agg(to_jsonb(s)::text,'|' ORDER BY id)) FROM session_apprenants s"), sessions)
        self.assertEqual(val(f"SELECT count(*)||'|'||min(id::text) FROM apprenants WHERE auth_user_id='{UA}'"), f'1|{A1}')
        self.assertEqual(val(f"SELECT count(*) FROM apprenants WHERE (id='{A1}' OR dossier_principal_id='{A1}') AND auth_user_id IS NOT NULL"), '1')
        self.assertEqual(val("SELECT count(*) FROM net.appels"), '0')   # aucun envoi automatique d'accès
        self.assertEqual(val(f"SELECT dossier_principal_id FROM inscriptions_formations WHERE operation_id='{op(900)}'"), A1)
        self.assertEqual(val("SELECT count(*) FROM audit_journal WHERE operation='dossiers.regroupement' AND cible_id='%s'" % A2), '1')
        self.assertEqual(val(f"SELECT compte_uid||'|'||compte_cote||'|'||jsonb_array_length(dossiers) FROM rattachements_dossiers WHERE racine_rattachee='{A2}' AND actif"), f'{UA}|principal|2')

    def test_09_double_clic_rejeu_et_concurrence(self):
        self.assertIn('deja_regroupe', val(rattacher(80, A1, A2, UA)))          # même clé
        self.assertIn('deja_regroupe', val(rattacher(81, A1, A2, UA)))          # fenêtre rouverte
        self.assertIn('deja_regroupe', val(rattacher(82, A2, A1, UA)))          # sens inverse
        self.assertEqual(val(f"SELECT count(*) FROM rattachements_dossiers WHERE racine_rattachee='{A2}'"), '1')
        out = []
        def go(n):
            try: out.append(val(rattacher(n, B1, B2)))
            except subprocess.CalledProcessError as e: out.append(e.output)
        th = [threading.Thread(target=go, args=(n,)) for n in (90, 91, 90, 92)]
        [t.start() for t in th]; [t.join() for t in th]
        self.assertEqual(sum('"etat": "regroupe"' in o for o in out), 1, out)
        self.assertEqual(sum('deja_regroupe' in o for o in out), 3, out)
        self.assertEqual(val(f"SELECT count(*) FROM rattachements_dossiers WHERE racine_rattachee='{B2}'"), '1')

    def test_10_deux_fiches_sans_compte_aucun_compte_ni_envoi(self):
        self.assertEqual(groupe(B1), '2')
        self.assertEqual(val(f"SELECT count(auth_user_id) FROM apprenants WHERE id='{B1}' OR dossier_principal_id='{B1}'"), '0')
        self.assertEqual(val("SELECT count(*) FROM net.appels"), '0')
        self.assertIn('P0634', err(admin(f"SELECT public.admin_activer_dossier_compte('{B2}')")))

    def test_11_acces_eleve_apres_regroupement_bascule_et_retour(self):
        self.assertEqual(val(as_user(UA, "SELECT count(*)||'|'||count(*) FILTER (WHERE actif) FROM public.mes_formations()")), '3|1')
        self.assertEqual(val(as_user(UA, "SELECT count(*) FROM apprenants")), '1')
        self.assertIn('P0632', err(as_user(UA, f"SELECT public.basculer_dossier_formation('{B2}')")))   # autre personne
        self.assertIn('P0632', err(as_user(UH, f"SELECT public.basculer_dossier_formation('{A2}')")))   # autre compte
        self.assertIn('bascule', val(as_user(UA, f"SELECT public.basculer_dossier_formation('{A2}')")))
        # « reconnexion » : nouvelle session du même compte, il retrouve le dossier choisi et lui seul
        self.assertEqual(val(as_user(UA, "SELECT id||'|'||formation_choisie FROM apprenants")), f'{A2}|continue-vtc')
        self.assertEqual(val(as_user(UA, f"SELECT public.est_proprietaire_apprenant('{A2}')||'|'||public.est_proprietaire_apprenant('{A1}')")), 'true|false')
        self.assertEqual(val(f"SELECT count(*) FROM apprenants WHERE auth_user_id='{UA}'"), '1')
        # le dossier actif ne change jamais l'identité : l'élève voit le nom de la fiche principale
        self.assertEqual(val(as_user(UA, "SELECT civilite||' '||prenom||' '||nom FROM apprenants")), 'Monsieur Mounir ADDAD')
        # un administrateur ne renomme pas la personne depuis un dossier rattaché ; les autres champs s'enregistrent
        self.assertIn('P0657', err(admin(f"UPDATE apprenants SET nom='ERREUR' WHERE id='{A2}'")))
        sql(admin(f"UPDATE apprenants SET nom='ADDAD', prenom='Mounir', ville='Lyon' WHERE id='{A2}'"))
        # écriture non interactive (formulaire élève, service) : identité conservée, tentative tracée, reste enregistré
        sql(f"UPDATE apprenants SET nom='MOUNIR', prenom='mounir', adresse='1 rue Test' WHERE id='{A2}'")
        self.assertEqual(val(f"SELECT prenom||' '||nom||'|'||adresse FROM apprenants WHERE id='{A2}'"), 'Mounir ADDAD|1 rue Test')
        self.assertEqual(val("SELECT count(*) FROM audit_journal WHERE operation='identite.modification_ignoree' AND apres->>'nom_recu'='MOUNIR'"), '1')
        # correction sur la fiche principale : appliquée à toutes ses formations, sans envoi
        sql(f"UPDATE apprenants SET adresse=NULL, ville=NULL WHERE id='{A2}'; DELETE FROM net.appels")
        sql(admin(f"UPDATE apprenants SET prenom='Mounir-Ali' WHERE id='{A1}'"))
        self.assertEqual(identites(A1), 'Monsieur Mounir-Ali ADDAD / Monsieur Mounir-Ali ADDAD / Monsieur Mounir-Ali ADDAD')
        sql(admin(f"UPDATE apprenants SET prenom='Mounir' WHERE id='{A1}'"))
        self.assertEqual(val(f"SELECT count(*) FROM net.appels WHERE body->>'apprenantId' <> '{A1}'"), '0')
        # une adresse par personne : le dossier relié sans compte ne change pas d'adresse isolément
        self.assertIn('P0570', err(f"UPDATE apprenants SET email='x@example.test' WHERE id='{A1}'"))

    def test_12_separation_tracee_et_etat_d_avant_retabli(self):
        rid = val(f"SELECT id FROM rattachements_dossiers WHERE racine_rattachee='{A2}' AND actif")
        self.assertIn('P0650', err(admin(f"SELECT public.delier_fiches_regroupees('{rid}','  ')")))
        # le compte est actif sur un dossier de la fiche rattachée alors qu'il venait de la principale : refus
        self.assertIn('P0656', err(admin(f"SELECT public.delier_fiches_regroupees('{rid}','erreur de personne')")))
        self.assertEqual(groupe(A1), '3')
        self.assertIn('bascule', val(admin(f"SELECT public.admin_activer_dossier_compte('{A1}')")))
        sql("DELETE FROM net.appels")
        sql("DELETE FROM net.appels"); avant = empreinte()
        self.assertIn('"etat": "delie"', val(admin(f"SELECT public.delier_fiches_regroupees('{rid}','erreur de personne')")))
        self.assertIn('deja_delie', val(admin(f"SELECT public.delier_fiches_regroupees('{rid}','erreur de personne')")))
        self.assertEqual(empreinte(), avant)
        self.assertEqual(groupe(A1) + groupe(A2), '12')
        # chaque fiche retrouve exactement son état d'avant le regroupement, identité d'origine comprise
        self.assertEqual(val(f"SELECT md5(string_agg((to_jsonb(x) - 'updated_at')::text, '|' ORDER BY id)) FROM apprenants x WHERE id IN ('{A1}','{A2}') OR dossier_principal_id='{A2}'"), Contrat.a_avant)
        self.assertEqual(identites(A2), '- MOUNIR Addad / - MOUNIR Addad')
        self.assertEqual(val(f"SELECT coalesce(dossier_principal_id::text,'racine') FROM apprenants WHERE id='{A2}'"), 'racine')
        self.assertEqual(val(f"SELECT dossier_principal_id||'|'||active FROM inscriptions_formations WHERE operation_id='{op(900)}'"), f'{A2}|true')
        self.assertEqual(val(f"SELECT auth_user_id FROM apprenants WHERE id='{A1}'"), UA)
        self.assertEqual(val(as_user(UA, "SELECT count(*) FROM public.mes_formations()")), '1')
        self.assertEqual(val("SELECT count(*) FROM net.appels"), '0')
        self.assertEqual(val(f"SELECT actif||'|'||motif_deliaison||'|'||(delie_par='{ADMIN}') FROM rattachements_dossiers WHERE id='{rid}'"), 'false|erreur de personne|true')
        self.assertEqual(val(f"SELECT count(*) FROM audit_journal WHERE operation='dossiers.separation' AND cible_id='{A2}'"), '1')

    def test_13_nouveau_regroupement_possible_apres_separation(self):
        self.assertIn('"etat": "regroupe"', val(rattacher(130, A2, A1, UA)))    # cette fois l'autre fiche est principale
        self.assertEqual(groupe(A2), '3')
        self.assertEqual(val(f"SELECT compte_cote FROM rattachements_dossiers WHERE racine_rattachee='{A1}' AND actif"), 'rattache')
        self.assertEqual(val(f"SELECT count(*)||'|'||min(id::text) FROM apprenants WHERE auth_user_id='{UA}'"), f'1|{A1}')
        self.assertEqual(val(as_user(UA, "SELECT count(*) FROM public.mes_formations()")), '3')
        # identité = celle de la fiche principale choisie cette fois, y compris sur le dossier qui porte le compte
        # (cette fiche principale n'a pas de civilité : celle déjà connue d'un dossier n'est pas effacée)
        self.assertEqual(identites(A2), 'Monsieur MOUNIR Addad / - MOUNIR Addad / - MOUNIR Addad')
        self.assertEqual(val(as_user(UA, "SELECT prenom||' '||nom FROM apprenants")), 'MOUNIR Addad')

    def test_15_regroupements_emboites_et_reprise_des_regroupements_existants(self):
        # reprise : un regroupement fait AVANT cette règle (journal sans identité, noms non alignés)
        sql(f"""SET app.identite_groupe_autorisee='on'; UPDATE apprenants SET nom='BENALY' WHERE id='{F2}';
               UPDATE rattachements_dossiers SET dossiers=(SELECT jsonb_agg(e - 'nom' - 'prenom' - 'civilite') FROM jsonb_array_elements(dossiers) e) WHERE racine_rattachee='{F2}'""")
        sql(IDENTITE.read_text())
        self.assertEqual(val(f"SELECT nom FROM apprenants WHERE id='{F2}'"), 'BENALI')
        self.assertEqual(val(f"SELECT dossiers->0->>'nom' FROM rattachements_dossiers WHERE racine_rattachee='{F2}' AND actif"), 'BENALY')
        sql("DELETE FROM net.appels")
        # emboîtement : D2 déjà rattachée à D1, puis D1 rattachée à une troisième fiche
        sql(f"INSERT INTO apprenants(id,nom,prenom,civilite,email,telephone,statut) VALUES ('{a(40)}','DOUBLON','Samuel','Monsieur','sam@example.test','0666778899','inscrit')")
        self.assertIn('"etat": "regroupe"', val(rattacher(150, a(40), D1, conf='{nom_different}')))
        self.assertEqual(identites(a(40)), 'Monsieur Samuel DOUBLON / Monsieur Samuel DOUBLON / Monsieur Samuel DOUBLON')
        rid = val(f"SELECT id FROM rattachements_dossiers WHERE racine_rattachee='{D1}' AND actif")
        self.assertIn('"etat": "delie"', val(admin(f"SELECT public.delier_fiches_regroupees('{rid}','essai emboîté')")))
        # D1 redevient principale avec son identité ; D2 reste rattachée à D1 et suit D1, pas son ancien nom
        self.assertEqual(identites(D1), '- Sam DOUBLON / - Sam DOUBLON')
        self.assertEqual(val(f"SELECT coalesce(dossier_principal_id::text,'-') FROM apprenants WHERE id='{D2}'"), D1)
        self.assertEqual(val("SELECT count(*) FROM net.appels"), '0')

    def test_14_journal_reserve_aux_administrateurs_aucune_suppression(self):
        self.assertEqual(val(as_user(UA, "SELECT count(*) FROM rattachements_dossiers")), '0')
        self.assertNotEqual(val(admin("SELECT count(*) FROM rattachements_dossiers")), '0')
        self.assertIn('permission denied', err(admin("DELETE FROM rattachements_dossiers")))
        self.assertIn('permission denied', err(admin("UPDATE rattachements_dossiers SET actif=false")))
        self.assertEqual(val("SELECT count(*) FROM apprenants WHERE id::text LIKE 'a1a1a1a1%'"), str(len(FICHES) + 5))

def main():
    subprocess.run(base.AS_USER + [base.INITDB, '-D', base.DATA, '-A', 'trust', '--no-locale', '-E', 'UTF8', '-U', 'lovable'], env=base.ENV, check=True, stdout=subprocess.DEVNULL)
    subprocess.run(base.AS_USER + [base.PG_CTL, '-D', base.DATA, '-l', base.TEMP + '/pg.log', '-o', f'-k {base.TEMP} -p {base.PORT} -h ""', '-w', 'start'], env=base.ENV, check=True, stdout=subprocess.DEVNULL)
    try:
        build()
        r = unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(Contrat))
        raise SystemExit(0 if r.wasSuccessful() else 1)
    finally:
        subprocess.run(base.AS_USER + [base.PG_CTL, '-D', base.DATA, '-m', 'immediate', 'stop'], env=base.ENV, stdout=subprocess.DEVNULL)

if __name__ == '__main__':
    main()
