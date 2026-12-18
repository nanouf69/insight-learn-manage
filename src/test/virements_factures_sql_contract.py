"""Rapprochement manuel virement → facture : règles exécutées dans PostgreSQL jetable, données fictives, sans réseau."""
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
MIGRATION = ROOT / 'docs/sql-revue/2026-12-18-virements-factures-rapprochements.sql'
TMP = tempfile.mkdtemp(prefix='virements-factures-', dir='/tmp')
os.chown(TMP, 1000, 1000)
AS_USER = ['setpriv', '--reuid=1000', '--regid=1000', '--clear-groups']
ENV = {k: v for k, v in os.environ.items() if not k.startswith(('PG', 'SUPABASE', 'VITE_', 'LOVABLE_'))}
PORT = '55498'
INITDB = os.path.realpath(shutil.which('initdb'))
PG_CTL = os.path.realpath(shutil.which('pg_ctl'))
U = lambda n: f'00000000-0000-0000-0000-{n:012d}'
ADMIN, ELEVE = U(1), U(2)
T1, T1BIS, T2, DEBIT, TJ = U(11), U(12), U(13), U(14), U(15)
F1, F2, BROUILLON = U(21), U(22), U(23)
OK = []


def sql(q):
    return subprocess.check_output(['psql', '-X', '-q', '-h', TMP, '-p', PORT, '-U', 'lovable', '-d', 'postgres', '-At', '-v', 'ON_ERROR_STOP=1', '-c', q], env=ENV, text=True, stderr=subprocess.STDOUT).strip()


def en(user, q):
    if user is None:
        return sql(f"SET ROLE anon; SET request.jwt.claim.sub=''; {q}")
    return sql(f"SET ROLE authenticated; SET request.jwt.claim.sub='{user}'; {q}")


def refuse(user, q, texte):
    try:
        en(user, q)
    except subprocess.CalledProcessError as e:
        assert texte in e.output, e.output
        return
    raise AssertionError('Une opération interdite a réussi : ' + q)


def passe(nom):
    OK.append(nom)
    print('PASS', nom)


def empreinte():
    return sql("SELECT md5((SELECT string_agg(t::text, '|' ORDER BY id) FROM public.transactions_bancaires t) || (SELECT string_agg(f::text, '|' ORDER BY id) FROM public.factures f) || (SELECT string_agg(j::text, '|' ORDER BY id) FROM public.justificatifs j))")


def rapprocher(user, t, f, op):
    return en(user, f"SELECT public.virement_facture_rapprocher('{t}','{f}','{op}')")


def main():
    subprocess.run(AS_USER + [INITDB, '-D', TMP + '/data', '-A', 'trust', '--no-locale', '-U', 'lovable'], env=ENV, check=True, stdout=subprocess.DEVNULL)
    subprocess.run(AS_USER + [PG_CTL, '-D', TMP + '/data', '-l', TMP + '/pg.log', '-o', f'-k {TMP} -p {PORT} -h ""', '-w', 'start'], env=ENV, check=True, stdout=subprocess.DEVNULL)
    try:
        sql(f'''CREATE SCHEMA auth; CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
          GRANT USAGE ON SCHEMA public, auth TO authenticated, anon, service_role;
          CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub', true),'')::uuid$$;
          CREATE TYPE public.app_role AS ENUM ('admin','moderator','user');
          CREATE TABLE public.user_roles(user_id uuid, role public.app_role);
          CREATE FUNCTION public.has_role(_user_id uuid,_role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=_role)$$;
          CREATE TABLE public.factures(id uuid PRIMARY KEY, numero text, statut text, montant_ttc numeric);
          CREATE TABLE public.justificatifs(id uuid PRIMARY KEY, facture_id uuid);
          CREATE TABLE public.transactions_bancaires(id uuid PRIMARY KEY, date_operation date, libelle text, montant numeric, banque text, justificatif_id uuid);
          INSERT INTO public.user_roles VALUES ('{ADMIN}','admin'),('{ELEVE}','user');
          INSERT INTO public.factures VALUES ('{F1}','FICTIF-1','en_attente',200),('{F2}','FICTIF-2','payee',200),('{BROUILLON}','BR-1','brouillon',200);
          INSERT INTO public.justificatifs VALUES ('{U(31)}','{F2}');
          INSERT INTO public.transactions_bancaires VALUES
            ('{T1}','2026-06-01','VIREMENT FICTIF',200,'Banque test',NULL),('{T1BIS}','2026-06-01','VIREMENT FICTIF',200,'Banque test',NULL),
            ('{T2}','2026-06-02','AUTRE VIREMENT',200,'Banque test',NULL),('{DEBIT}','2026-06-03','PAIEMENT CARTE',-50,'Banque test',NULL),
            ('{TJ}','2026-06-04','VIREMENT JUSTIFIE',200,'Banque test','{U(31)}');''')
        avant = empreinte()
        sql(MIGRATION.read_text())
        assert empreinte() == avant
        passe('migration additive : factures, virements et justificatifs existants identiques')

        refuse(ELEVE, f"SELECT public.virement_facture_rapprocher('{T1}','{F1}','{U(41)}')", 'réservé aux administrateurs')
        refuse(None, f"SELECT public.virement_facture_rapprocher('{T1}','{F1}','{U(41)}')", 'permission denied')
        refuse(ADMIN, f"INSERT INTO public.virements_factures_rapprochements(operation_id,transaction_id,facture_id,cree_par) VALUES ('{U(41)}','{T1}','{F1}','{ADMIN}')", 'permission denied')
        passe('seul un administrateur rapproche, et uniquement par la fonction prévue')

        lien = rapprocher(ADMIN, T1, F1, U(41))
        assert rapprocher(ADMIN, T1, F1, U(41)) == lien
        assert sql('SELECT count(*) FROM public.virements_factures_rapprochements') == '1'
        passe('un clic répété (même opération) ne crée pas de second rapprochement')

        refuse(ADMIN, f"SELECT public.virement_facture_rapprocher('{T1}','{F2}','{U(42)}')", 'déjà rapproché')
        refuse(ADMIN, f"SELECT public.virement_facture_rapprocher('{T1BIS}','{F2}','{U(43)}')", 'déjà rapproché')
        passe('un virement déjà rapproché, ou sa copie importée deux fois, est refusé')

        refuse(ADMIN, f"SELECT public.virement_facture_rapprocher('{DEBIT}','{F1}','{U(44)}')", 'virement reçu')
        refuse(ADMIN, f"SELECT public.virement_facture_rapprocher('{T2}','{BROUILLON}','{U(45)}')", 'brouillon ou annulée')
        refuse(ADMIN, f"SELECT public.virement_facture_rapprocher('{T2}','{U(99)}','{U(46)}')", 'Facture introuvable')
        refuse(ADMIN, f"SELECT public.virement_facture_rapprocher('{TJ}','{F1}','{U(47)}')", 'par un justificatif')
        passe('débit, brouillon, facture inconnue et virement déjà justifié sont refusés')

        assert en(ELEVE, 'SELECT count(*) FROM public.virements_factures_rapprochements') == '0'
        assert en(ADMIN, 'SELECT count(*) FROM public.virements_factures_rapprochements') == '1'
        refuse(ELEVE, f"SELECT public.virement_facture_annuler('{lien}')", 'réservé aux administrateurs')
        passe('lecture et annulation fermées aux comptes non administrateurs')

        assert en(ADMIN, f"SELECT public.virement_facture_annuler('{lien}')") == 't'
        assert en(ADMIN, f"SELECT public.virement_facture_annuler('{lien}')") == 'f'
        assert sql('SELECT count(*) FROM public.virements_factures_rapprochements WHERE annule_le IS NOT NULL') == '1'
        rapprocher(ADMIN, T1BIS, F2, U(48))
        assert sql('SELECT count(*) FROM public.virements_factures_rapprochements') == '2'
        passe('annulation conservée en historique, nouveau rapprochement possible ensuite')

        assert empreinte() == avant
        passe('après tous les essais : aucune facture, virement ni justificatif modifié')
        print(f'{len(OK)} contrôles PASS')
    finally:
        subprocess.run(AS_USER + [PG_CTL, '-D', TMP + '/data', '-m', 'immediate', 'stop'], env=ENV, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        shutil.rmtree(TMP, ignore_errors=True)


if __name__ == '__main__':
    main()
