"""Contrat du verrou des attestations FC sur PostgreSQL JETABLE uniquement.
Fonctions recopiées en LECTURE SEULE depuis le catalogue réel ; aucune écriture hors base jetable.
Usage : python3 src/test/attestation_fc_verrou_sql_contract.py"""
import os, subprocess, tempfile, unittest, json, shutil

FNS = ['presentiel_signature_valide', 'attestation_fc_autorisee', 'garde_attestation_fc_emargements']
def live(q): return subprocess.check_output(['psql', '-X', '-At', '-v', 'ON_ERROR_STOP=1', '-c', q], text=True).strip()
SIG = 'data:image/png;base64,' + 'A' * 400
AS = ['setpriv', '--reuid=1000', '--regid=1000', '--clear-groups']
A = '11111111-1111-1111-1111-111111111111'

class Contrat(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        defs = [live(f"select pg_get_functiondef('public.{f}'::regproc)") for f in FNS]
        cls.dir = tempfile.mkdtemp(dir='/tmp'); os.chown(cls.dir, 1000, 1000); env = {k: v for k, v in os.environ.items() if not k.startswith('PG')}
        cls.env = env; d = cls.dir
        subprocess.run(AS + [os.path.realpath(shutil.which('initdb')), '-D', d + '/db', '-U', 'postgres', '-A', 'trust', '--no-locale'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, env=env)
        subprocess.run(AS + [os.path.realpath(shutil.which('pg_ctl')), '-D', d + '/db', '-l', d + '/pg.log', '-o', f'-k {d} -p 55471 -h ""', '-w', 'start'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, env=env)
        cls.sql("""CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
          CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
          CREATE TABLE apprenants (id uuid primary key, auth_user_id uuid, dossier_principal_id uuid, deleted_at timestamptz, abandonnee boolean);
          CREATE TABLE audit_journal (event_id bigserial, operation text, cible_type text, cible_id text, apprenant_id uuid, auteur uuid, avant jsonb, apres jsonb, origine text);
          CREATE TABLE sessions (id uuid primary key default gen_random_uuid(), nom text, date_debut date, date_fin date, heure_debut text, heure_fin text);
          CREATE TABLE session_apprenants (apprenant_id uuid, session_id uuid, liste_attente boolean default false);
          CREATE TABLE emargements_fc (apprenant_id uuid, date_emargement date, demi_journee text, signature_data_url text, signed_at timestamptz, absent boolean default false, masque boolean default false);
          CREATE TABLE documents_inscription (id uuid primary key default gen_random_uuid(), apprenant_id uuid, titre text, type_document text, url text, statut text);
          CREATE TABLE fc_signatures_papier (apprenant_id uuid, session_id uuid, document_id uuid, date_presence date, creneau text, heures numeric);
          CREATE TABLE user_roles (user_id uuid, role text);
          CREATE FUNCTION has_role(u uuid, r text) RETURNS boolean LANGUAGE sql AS $$ select exists(select 1 from user_roles where user_id=u and role=r) $$;""")
        for d_ in defs: cls.sql(d_)
        m = open('docs/sql-revue/2026-12-29-fusion-orthographe-attestation.sql').read()
        cls.sql(m[:m.index('CREATE OR REPLACE FUNCTION public.rattacher_fiches_existantes')])
        cls.sql(open('docs/sql-revue/2026-12-29-attestation-fc-par-session.sql').read())
        cls.sql("CREATE TRIGGER trg BEFORE INSERT OR UPDATE ON documents_inscription FOR EACH ROW EXECUTE FUNCTION garde_attestation_fc_emargements();")

    @classmethod
    def tearDownClass(cls):
        subprocess.run(AS + [os.path.realpath(shutil.which('pg_ctl')), '-D', cls.dir + '/db', '-m', 'immediate', 'stop'], capture_output=True, env=cls.env); shutil.rmtree(cls.dir, True)

    @classmethod
    def sql(cls, q, check=True):
        return subprocess.run(['psql', '-X', '-At', '-h', cls.dir, '-p', '55471', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c', q], capture_output=True, text=True, check=check, env=cls.env)

    def setUp(self):
        self.sql(f"""TRUNCATE audit_journal, apprenants, sessions, session_apprenants, emargements_fc, documents_inscription, user_roles;
          INSERT INTO apprenants VALUES ('{A}', '22222222-2222-2222-2222-222222222222');
          INSERT INTO sessions (id, nom, date_debut, date_fin) VALUES ('33333333-3333-3333-3333-333333333333','Formation Continue VTC - 21 et 22 juillet 2026','2026-07-21','2026-07-22');
          INSERT INTO session_apprenants VALUES ('{A}','33333333-3333-3333-3333-333333333333',false);""")

    def signer(self, slots, **kw):
        for d, c in slots:
            sig = kw.get('sig', SIG); ab = kw.get('absent', False); m = kw.get('masque', False); st = kw.get('signed_at', "now()")
            self.sql(f"INSERT INTO emargements_fc VALUES ('{A}','{d}','{c}',{'NULL' if sig is None else repr(sig)},{st},{ab},{m})")
    def ctrl(self): return json.loads(self.sql(f"select attestation_fc_controle('{A}')").stdout)
    def depot(self): return self.sql(f"INSERT INTO documents_inscription (apprenant_id, type_document, url) VALUES ('{A}','attestation-fc','x')", check=False)

    QUATRE = [('2026-07-21','matin'),('2026-07-21','apres_midi'),('2026-07-22','matin'),('2026-07-22','apres_midi')]
    def test_0_a_4_signatures(self):
        for n in range(5):
            self.setUp(); self.signer(self.QUATRE[:n]); r = self.ctrl()
            self.assertEqual((r['signes'], r['requis'], len(r['manquants'])), (n, 4, 4 - n))
            self.assertEqual(r['autorise'], n == 4)
            self.assertEqual(self.depot().returncode == 0, n == 4, f'{n} signatures')
    def test_image_vide_connue_jamais_comptee(self):
        # Même forme que le PNG vide relevé (3782 caractères, fin connue) : refusé par presentiel_signature_valide.
        fin = '2CZqFIIAAQIECBAgQOABapcAwbzSp88AAAAASUVORK5CYII='; vide = 'data:image/png;base64,' + 'A' * (3782 - 22 - len(fin)) + fin
        self.signer(self.QUATRE[:3]); self.signer(self.QUATRE[3:], sig=vide); r = self.ctrl()
        self.assertEqual((r['signes'], r['autorise'], len(r['manquants'])), (3, False, 1)); self.assertNotEqual(self.depot().returncode, 0)
    def test_manquants_nommes(self):
        self.signer(self.QUATRE[:3]); self.assertEqual(self.ctrl()['manquants'], [{'date': '2026-07-22', 'creneau': 'apres_midi'}])
    def test_feuille_vierge_absence_masquee_non_synchronisee_refusees(self):
        cas = [dict(sig=None), dict(sig=''), dict(sig='data:image/png;base64,'), dict(sig='https://x/emargement.pdf'), dict(absent=True), dict(masque=True), dict(signed_at='NULL')]
        for k in cas:
            self.setUp(); self.signer(self.QUATRE[:3]); self.signer(self.QUATRE[3:], **k)
            self.assertFalse(self.ctrl()['autorise'], k); self.assertNotEqual(self.depot().returncode, 0, k)
    def test_sans_session_fc_refus(self):
        self.sql("TRUNCATE session_apprenants"); self.signer(self.QUATRE)
        self.assertFalse(self.ctrl()['autorise']); self.assertNotEqual(self.depot().returncode, 0)
    def test_liste_attente_refus(self):
        self.sql("UPDATE session_apprenants SET liste_attente=true"); self.signer(self.QUATRE); self.assertFalse(self.ctrl()['autorise'])
    def test_autres_documents_non_concernes(self):
        r = self.sql(f"INSERT INTO documents_inscription (apprenant_id, type_document, url) VALUES ('{A}','devis','x')", check=False)
        self.assertEqual(r.returncode, 0)
    def test_acces_direct_autre_compte_refuse(self):
        self.signer(self.QUATRE)
        r = json.loads(self.sql(f"set test.uid='99999999-9999-9999-9999-999999999999'; select attestation_fc_autorisee('{A}')").stdout.splitlines()[-1])
        self.assertEqual((r['autorise'], r['motif']), (False, 'Accès refusé'))
        r = json.loads(self.sql(f"set test.uid='22222222-2222-2222-2222-222222222222'; select attestation_fc_autorisee('{A}')").stdout.splitlines()[-1])
        self.assertTrue(r['autorise'])

    # Deux fiches fusionnées : novembre (signée) et décembre (vide).
    B = '44444444-4444-4444-4444-444444444444'
    def deux_fiches(self, lien=True, debut='2026-07-28', fin='2026-07-29', nom='Formation Continue VTC - 28 et 29 juillet 2026'):
        self.sql(f"""INSERT INTO apprenants (id, dossier_principal_id) VALUES ('{self.B}', {f"'{A}'" if lien else 'NULL'});
          INSERT INTO sessions (id, nom, date_debut, date_fin) VALUES ('55555555-5555-5555-5555-555555555555','{nom}','{debut}','{fin}');
          INSERT INTO session_apprenants VALUES ('{self.B}','55555555-5555-5555-5555-555555555555',false);""")
    def ctrlb(self): return json.loads(self.sql(f"select attestation_fc_controle('{self.B}')").stdout)
    def test_signatures_de_l_autre_fiche_fusionnee(self):
        for d, c in self.QUATRE: self.signer([(d, c)], signed_at=f"'{d} 12:00+02'")
        self.deux_fiches(lien=False); self.assertEqual((self.ctrlb()['autorise'], self.ctrlb()['signes']), (False, 0))
        self.sql(f"UPDATE apprenants SET dossier_principal_id='{A}' WHERE id='{self.B}'")
        r = self.ctrlb(); self.assertTrue(r['autorise'], r); self.assertEqual(r['dates'], ['2026-07-21', '2026-07-22'])
        self.sql(f"INSERT INTO documents_inscription (apprenant_id, type_document, url) VALUES ('{self.B}','attestation-fc','x')")
        self.sql("UPDATE emargements_fc SET masque=true WHERE demi_journee='matin' AND date_emargement='2026-07-22'")
        self.assertFalse(self.ctrlb()['autorise'])
    def test_autre_filiere_ou_trop_ancienne_jamais_comptee(self):
        for d, c in self.QUATRE: self.signer([(d, c)], signed_at=f"'{d} 12:00+02'")
        self.deux_fiches(nom='Formation Continue TAXI - x'); self.assertFalse(self.ctrlb()['autorise'])
        self.sql("UPDATE sessions SET nom='Formation Continue VTC - x', date_debut='2031-07-21', date_fin='2031-07-22' WHERE id='55555555-5555-5555-5555-555555555555'")
        self.assertFalse(self.ctrlb()['autorise'])
    def test_signature_faite_un_jour_de_l_autre_session_a_confirmer(self):
        self.signer(self.QUATRE[:2], signed_at="'2026-07-21 12:00+02'"); self.signer(self.QUATRE[2:], signed_at="'2026-07-29 09:49+02'")
        self.deux_fiches(); prop = ['2026-07-21', '2026-07-29']
        avant = self.sql('select md5(string_agg(e::text, chr(10) order by e::text)) from emargements_fc e').stdout
        for r in (self.ctrl(), self.ctrlb()): self.assertEqual((r['autorise'], r['dates_a_confirmer']), (False, prop))
        admin = "insert into user_roles values ('66666666-6666-6666-6666-666666666666','admin'); set test.uid='66666666-6666-6666-6666-666666666666';"
        appel = lambda d: f"select attestation_fc_confirmer_dates('{self.B}','{d}'::text[])"
        self.assertNotEqual(self.sql("set test.uid='22222222-2222-2222-2222-222222222222';" + appel('{2026-07-21,2026-07-29}'), check=False).returncode, 0)
        self.assertNotEqual(self.sql(admin + appel('{2026-07-21,2026-07-22}'), check=False).returncode, 0)
        self.assertEqual(self.sql(admin + appel('{2026-07-21,2026-07-29}'), check=False).returncode, 0)
        for r in (self.ctrl(), self.ctrlb()): self.assertEqual((r['autorise'], r['dates']), (True, prop))
        self.assertEqual(self.sql('select md5(string_agg(e::text, chr(10) order by e::text)) from emargements_fc e').stdout, avant)

    def test_taxi_et_vtc_controles_chacun_sur_sa_session(self):
        # session TAXI signée, session VTC plus récente vide, même fiche
        T, V = '33333333-3333-3333-3333-333333333333', '55555555-5555-5555-5555-555555555555'
        self.sql(f"UPDATE sessions SET nom='Formation continue TAXI' WHERE id='{T}'")
        self.sql(f"""INSERT INTO sessions (id, nom, date_debut, date_fin) VALUES ('{V}','Formation Continue VTC - x','2026-08-04','2026-08-05');
          INSERT INTO session_apprenants VALUES ('{A}','{V}',false)""")
        for d, c in self.QUATRE: self.signer([(d, c)], signed_at=f"'{d} 12:00+02'")
        f = lambda s: json.loads(self.sql(f"select attestation_fc_controle_session('{A}','{s}')").stdout)
        self.assertTrue(f(T)['autorise']); self.assertEqual(f(T)['session_id'], T)
        self.assertEqual((f(V)['autorise'], f(V)['signes']), (False, 0)); self.assertFalse(self.ctrl()['autorise'])
        d = lambda x: self.sql(f"INSERT INTO documents_inscription (apprenant_id, titre, type_document, url) VALUES ('{A}','Attestation formation continue {x}','attestation-fc','x')", check=False).returncode
        self.assertEqual(d('TAXI'), 0); self.assertNotEqual(d('VTC'), 0)
        r = self.sql(f"set test.uid='99999999-9999-9999-9999-999999999999'; select attestation_fc_autorisee_session('{A}','{T}')").stdout
        self.assertIn('Accès refusé', r)

if __name__ == '__main__': unittest.main(verbosity=2)
