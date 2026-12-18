"""Compte de résultat et bilan : classements, règles, ouverture et inventaire exécutés dans PostgreSQL jetable, données fictives, sans réseau."""
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
MIGRATION = ROOT / 'docs/sql-revue/2026-12-18-compta-etats-financiers.sql'
TMP = tempfile.mkdtemp(prefix='compta-etats-', dir='/tmp')
os.chown(TMP, 1000, 1000)
AS_USER = ['setpriv', '--reuid=1000', '--regid=1000', '--clear-groups']
ENV = {k: v for k, v in os.environ.items() if not k.startswith(('PG', 'SUPABASE', 'VITE_', 'LOVABLE_'))}
PORT = '55499'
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


def classer(user, op, t, lignes, extra=''):
    return en(user, f"SELECT public.compta_classer('{op}','{t}','{lignes}'::jsonb{extra})")


def ecrire(user, op, type_, date, lignes):
    return en(user, f"SELECT public.compta_ecriture_enregistrer('{op}','{type_}','{date}','{lignes}'::jsonb)")


def main():
    subprocess.run(AS_USER + [INITDB, '-D', TMP + '/data', '-A', 'trust', '--no-locale', '-U', 'lovable'], env=ENV, check=True, stdout=subprocess.DEVNULL)
    subprocess.run(AS_USER + [PG_CTL, '-D', TMP + '/data', '-l', TMP + '/pg.log', '-o', f'-k {TMP} -p {PORT} -h ""', '-w', 'start'], env=ENV, check=True, stdout=subprocess.DEVNULL)
    try:
        sql(f"""CREATE SCHEMA auth; CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
          GRANT USAGE ON SCHEMA public, auth TO authenticated, anon, service_role;
          CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub', true),'')::uuid$$;
          CREATE TYPE public.app_role AS ENUM ('admin','moderator','user');
          CREATE TABLE public.user_roles(user_id uuid, role public.app_role);
          CREATE FUNCTION public.has_role(_user_id uuid,_role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=_role)$$;
          CREATE TABLE public.factures(id uuid PRIMARY KEY, numero text, statut text, montant_ttc numeric);
          CREATE TABLE public.justificatifs(id uuid PRIMARY KEY, facture_id uuid);
          CREATE TABLE public.transactions_bancaires(id uuid PRIMARY KEY, date_operation date, libelle text, montant numeric, banque text, justificatif_id uuid);
          INSERT INTO public.user_roles VALUES ('{ADMIN}','admin'),('{ELEVE}','user');
          INSERT INTO public.factures VALUES ('{F1}','FICTIF-1','en_attente',200);
          INSERT INTO public.justificatifs VALUES ('{U(31)}',NULL);
          INSERT INTO public.transactions_bancaires VALUES
            ('{T1}','2026-06-01','LOYER FICTIF',-1200,'Banque test',NULL),('{T2}','2026-06-02','ACHAT FICTIF',-300.50,'Banque test',NULL),
            ('{DEBIT}','2026-06-03','OPERATION NULLE',0,'Banque test',NULL),('{TJ}','2026-06-04','VIREMENT FICTIF',500,'Banque test',NULL);""")
        avant = empreinte()
        sql(MIGRATION.read_text())
        assert empreinte() == avant
        passe('migration additive : factures, opérations bancaires et justificatifs existants identiques')

        L1 = '[{"compte":"6132","montant":"1200.00"}]'
        refuse(ELEVE, f"SELECT public.compta_classer('{U(41)}','{T1}','{L1}'::jsonb)", 'réservée aux administrateurs')
        refuse(None, f"SELECT public.compta_classer('{U(41)}','{T1}','{L1}'::jsonb)", 'permission denied')
        for table in ('compta_classements(operation_id,transaction_id,lignes,cree_par) VALUES', 'compta_regles(libelle_cle,sens,compte,cree_par) VALUES', 'compta_exercices(debut,fin,cree_par) VALUES'):
            refuse(ADMIN, f"INSERT INTO public.{table} (" + ("'" + U(41) + "','" + T1 + "','[]','" + ADMIN + "'" if 'classements' in table else "'x y z',-1,'6132','" + ADMIN + "'" if 'regles' in table else "'2026-01-01','2026-12-31','" + ADMIN + "'") + ")", 'permission denied')
        assert en(ELEVE, 'SELECT (SELECT count(*) FROM public.compta_classements) + (SELECT count(*) FROM public.compta_ecritures_manuelles)') == '0'
        passe('seul un administrateur classe, et uniquement par les fonctions prévues ; lecture fermée aux autres comptes')

        c1 = classer(ADMIN, U(41), T1, L1)
        assert classer(ADMIN, U(41), T1, L1) == c1
        assert sql('SELECT count(*) FROM public.compta_classements') == '1'
        refuse(ADMIN, f"SELECT public.compta_classer('{U(42)}','{T1}','{L1}'::jsonb)", 'déjà classée')
        passe('un clic répété ne crée pas de second classement ; une opération déjà classée est refusée')

        refuse(ADMIN, f"""SELECT public.compta_classer('{U(43)}','{T2}','[{{"compte":"6064","montant":"300.00"}}]'::jsonb)""", 'doit être égale')
        refuse(ADMIN, f"""SELECT public.compta_classer('{U(43)}','{T2}','[{{"compte":"5121","montant":"300.50"}}]'::jsonb)""", 'hors banque')
        refuse(ADMIN, f"""SELECT public.compta_classer('{U(43)}','{T2}','[{{"compte":"abc","montant":"300.50"}}]'::jsonb)""", 'plan comptable')
        refuse(ADMIN, f"""SELECT public.compta_classer('{U(43)}','{DEBIT}','[{{"compte":"6064","montant":"1"}}]'::jsonb)""", 'sans montant')
        refuse(ADMIN, f"""SELECT public.compta_classer('{U(43)}','{U(99)}','[{{"compte":"6064","montant":"1"}}]'::jsonb)""", 'introuvable')
        classer(ADMIN, U(43), T2, '[{"compte":"6064","montant":"100.50"},{"compte":"2183","montant":"200"}]', f", '2026-05-31', '{U(31)}', 'ventilation fictive'")
        assert sql(f"SELECT date_rattachement || '|' || jsonb_array_length(lignes) FROM public.compta_classements WHERE transaction_id='{T2}'") == '2026-05-31|2'
        passe('ventilation exacte au centime exigée ; banque, compte inconnu, montant nul et opération inconnue refusés')

        refuse(ADMIN, f"""SELECT public.compta_classer('{U(44)}','{TJ}','[{{"compte":"7061","montant":"200"}},{{"compte":"7062","montant":"300"}}]'::jsonb, NULL, NULL, NULL, 'virement fictif')""", 'un seul compte')
        classer(ADMIN, U(44), TJ, '[{"compte":"7580","montant":"500"}]', ", NULL, NULL, NULL, 'virement fictif'")
        assert sql("SELECT libelle_cle || '|' || sens || '|' || compte FROM public.compta_regles WHERE annule_le IS NULL") == 'virement fictif|1|7580'
        regle = sql('SELECT id FROM public.compta_regles')
        passe('une règle ne naît que d\'une validation explicite, sur un seul compte')

        assert en(ADMIN, f"SELECT public.compta_classement_annuler('{c1}')") == 't'
        assert en(ADMIN, f"SELECT public.compta_classement_annuler('{c1}')") == 'f'
        classer(ADMIN, U(45), T1, '[{"compte":"6135","montant":"1200"}]')
        assert sql(f"SELECT count(*) || '|' || count(annule_le) FROM public.compta_classements WHERE transaction_id='{T1}'") == '2|1'
        refuse(ELEVE, f"SELECT public.compta_regle_annuler('{regle}')", 'réservée aux administrateurs')
        assert en(ADMIN, f"SELECT public.compta_regle_annuler('{regle}')") == 't'
        passe('annulation conservée en historique, correction possible ensuite, règle annulable')

        OUV = '[{"compte":"5121","libelle":"Banque","debit":"1000"},{"compte":"101","libelle":"Capital","credit":"1000"}]'
        refuse(ELEVE, f"SELECT public.compta_ecriture_enregistrer('{U(51)}','ouverture','2026-01-01','{OUV}'::jsonb)", 'réservée aux administrateurs')
        refuse(ADMIN, f"""SELECT public.compta_ecriture_enregistrer('{U(51)}','ouverture','2026-01-01','[{{"compte":"5121","libelle":"Banque","debit":"1000"}},{{"compte":"101","libelle":"Capital","credit":"900"}}]'::jsonb)""", 'non équilibrée')
        refuse(ADMIN, f"""SELECT public.compta_ecriture_enregistrer('{U(51)}','ouverture','2026-01-01','[{{"compte":"5121","libelle":"Banque","debit":"1000"}},{{"compte":"706","libelle":"Ventes","credit":"1000"}}]'::jsonb)""", 'comptes de bilan')
        refuse(ADMIN, f"""SELECT public.compta_ecriture_enregistrer('{U(51)}','inventaire','2026-12-31','[{{"compte":"6811","libelle":"Dotation","debit":"100","credit":"100"}},{{"compte":"2818","libelle":"Amortissement","credit":"100"}}]'::jsonb)""", 'un seul montant')
        refuse(ADMIN, f"""SELECT public.compta_ecriture_enregistrer('{U(51)}','inventaire','2026-12-31','[{{"compte":"6811","libelle":"Dotation","debit":"100"}}]'::jsonb)""", 'au moins deux lignes')
        piece = ecrire(ADMIN, U(51), 'ouverture', '2026-01-01', OUV)
        assert ecrire(ADMIN, U(51), 'ouverture', '2026-01-01', OUV) == piece
        refuse(ADMIN, f"SELECT public.compta_ecriture_enregistrer('{U(52)}','ouverture','2026-01-01','{OUV}'::jsonb)", 'existe déjà')
        ecrire(ADMIN, U(53), 'inventaire', '2026-12-31', '[{"compte":"6811","libelle":"Dotation fictive","debit":"250.10"},{"compte":"2818","libelle":"Amortissement fictif","credit":"250.10"}]')
        assert sql("SELECT sum(debit) = sum(credit) AND count(*) = 4 FROM public.compta_ecritures_manuelles") == 't'
        assert en(ADMIN, f"SELECT public.compta_ecriture_annuler('{piece}')") == 't'
        ecrire(ADMIN, U(54), 'ouverture', '2026-01-01', OUV)
        assert sql("SELECT count(*) FILTER (WHERE annule_le IS NULL) || '|' || count(*) FROM public.compta_ecritures_manuelles WHERE type='ouverture'") == '2|4'
        passe('ouverture et inventaire : partie double exigée, une seule balance d\'ouverture active par date, annulation conservée')

        refuse(ADMIN, "SELECT public.compta_exercice_ajouter('2026-12-31','2026-01-01')", 'invalides')
        ex = en(ADMIN, "SELECT public.compta_exercice_ajouter('2026-01-01','2026-12-31')")
        assert en(ADMIN, "SELECT public.compta_exercice_ajouter('2026-01-01','2026-12-31')") == ex
        refuse(ADMIN, "SELECT public.compta_exercice_ajouter('2026-07-01','2027-06-30')", 'chevauche')
        refuse(ELEVE, "SELECT public.compta_exercice_ajouter('2027-01-01','2027-12-31')", 'réservée aux administrateurs')
        passe('exercices paramétrables sans chevauchement, réservés aux administrateurs')

        assert empreinte() == avant
        passe('après tous les essais : aucune facture, opération bancaire ni justificatif modifié')
        print(f'{len(OK)} contrôles PASS')
    finally:
        subprocess.run(AS_USER + [PG_CTL, '-D', TMP + '/data', '-m', 'immediate', 'stop'], env=ENV, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        shutil.rmtree(TMP, ignore_errors=True)


if __name__ == '__main__':
    main()
