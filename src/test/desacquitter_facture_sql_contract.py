"""Désacquittement d'une facture sur PostgreSQL JETABLE (tables recopiées du catalogue réel, aucune écriture réelle).
Usage : python3 src/test/desacquitter_facture_sql_contract.py"""
import importlib.util, pathlib, subprocess, sys, unittest
ROOT = pathlib.Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('mi', ROOT / 'src/test/multi_inscriptions_sql_contract.py'); mi = importlib.util.module_from_spec(spec); spec.loader.exec_module(mi)
sql, err, as_user = mi.sql, mi.err, mi.as_user
ADMIN = mi.ADMIN; ELEVE = 'bbbbbbbb-0000-4000-8000-000000000009'
F1 = 'ffffffff-0000-4000-8000-000000000001'; F2 = 'ffffffff-0000-4000-8000-000000000002'
MIGRATION = ROOT / 'drizzle/migrations/0385_desacquitter_facture.sql'

class Contrat(unittest.TestCase):
    def test_1_refus_non_admin_et_anonyme(self):
        self.assertIn('42501', err(as_user(ELEVE, f"SELECT public.desacquitter_facture('{F1}')")))
        self.assertIn('permission denied', err(f"SET ROLE anon; SELECT public.desacquitter_facture('{F1}')"))
        self.assertEqual(sql(f"SELECT statut||'|'||(SELECT count(*) FROM facture_paiements WHERE facture_id='{F1}') FROM factures WHERE id='{F1}'"), 'payee|2')
    def test_2_desacquitte_journalise_et_ne_touche_que_cette_facture(self):
        r = sql(as_user(ADMIN, f"SELECT public.desacquitter_facture('{F1}')"))
        self.assertIn('"paiements_retires": 2', r)
        self.assertEqual(sql(f"SELECT statut||'|'||coalesce(date_paiement::text,'NULL')||'|'||numero||'|'||montant_ttc::numeric(10,2) FROM factures WHERE id='{F1}'"), 'en_attente|NULL|20261224002|200.00')
        self.assertEqual(sql("SELECT facture_id||'|'||montant::numeric(10,2) FROM facture_paiements"), f'{F2}|299.00')
        self.assertEqual(sql(f"SELECT statut FROM factures WHERE id='{F2}'"), 'payee')
        self.assertEqual(sql("SELECT jsonb_array_length(avant->'paiements')||'|'||(avant->>'statut')||'|'||(SELECT sum((x->>'montant')::numeric)::numeric(10,2) FROM jsonb_array_elements(avant->'paiements') x) FROM audit_journal WHERE operation='facture.desacquittement'"), '2|payee|200.00')
    def test_3_rejeu_sans_effet_et_facture_inconnue(self):
        self.assertIn('deja_non_payee', sql(as_user(ADMIN, f"SELECT public.desacquitter_facture('{F1}')")))
        self.assertEqual(sql("SELECT count(*) FROM audit_journal WHERE operation='facture.desacquittement'"), '1')
        self.assertIn('P0640', err(as_user(ADMIN, "SELECT public.desacquitter_facture('ffffffff-0000-4000-8000-0000000000ff')")))

def main():
    S = subprocess
    S.run(mi.AS_USER + [mi.INITDB, '-D', mi.DATA, '-A', 'trust', '--no-locale', '-U', 'lovable'], env=mi.ENV, check=True, stdout=S.DEVNULL)
    S.run(mi.AS_USER + [mi.PG_CTL, '-D', mi.DATA, '-l', mi.TEMP + '/pg.log', '-o', f'-k {mi.TEMP} -p {mi.PORT} -h ""', '-w', 'start'], env=mi.ENV, check=True, stdout=S.DEVNULL)
    try:
        sql('CREATE DATABASE t', 'postgres'); sql(mi.STUBS)
        for t in ['factures', 'facture_paiements', 'audit_journal']: sql(mi.table_ddl(t))
        sql("ALTER TABLE public.audit_journal ALTER COLUMN event_id SET DEFAULT nextval('audit_journal_event_id_seq')")
        sql(mi.fn('has_role')); sql(MIGRATION.read_text())
        sql(f"""INSERT INTO user_roles VALUES ('{ADMIN}','admin');
          INSERT INTO factures(id, numero, client_nom, statut, montant_ttc, date_paiement) VALUES ('{F1}','20261224002','Client fictif','payee',200,'2026-12-24'),('{F2}','20261224003','Client fictif','payee',299,'2026-12-24');
          INSERT INTO facture_paiements(id, facture_id, montant, date_paiement, moyen_paiement) VALUES
            (gen_random_uuid(),'{F1}',50,'2026-12-20','virement'),(gen_random_uuid(),'{F1}',150,'2026-12-24','cb'),(gen_random_uuid(),'{F2}',299,'2026-12-24','virement');""")
        r = unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(Contrat))
        raise SystemExit(0 if r.wasSuccessful() else 1)
    finally:
        S.run(mi.AS_USER + [mi.PG_CTL, '-D', mi.DATA, '-m', 'immediate', 'stop'], env=mi.ENV, stdout=S.DEVNULL)
if __name__ == '__main__': main()
