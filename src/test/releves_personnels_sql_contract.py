"""Relevés personnels : type de compte et lignes séparées, exécutés dans PostgreSQL jetable, données fictives, sans réseau."""
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
MIGRATION = ROOT / 'docs/sql-revue/2026-12-21-releves-personnels.sql'
TMP = tempfile.mkdtemp(prefix='releves-perso-', dir='/tmp')
os.chown(TMP, 1000, 1000)
AS_USER = ['setpriv', '--reuid=1000', '--regid=1000', '--clear-groups']
ENV = {k: v for k, v in os.environ.items() if not k.startswith(('PG', 'SUPABASE', 'VITE_', 'LOVABLE_'))}
PORT = '55503'
INITDB = os.path.realpath(shutil.which('initdb'))
PG_CTL = os.path.realpath(shutil.which('pg_ctl'))
U = lambda n: f'00000000-0000-0000-0000-{n:012d}'
ADMIN, ELEVE = U(1), U(2)
BOURSO, AUTRE_BOURSO, SOCIETE, SOCIETE_LIEE = '363e07f6-4059-482b-8ac5-8feb49a6363c', U(11), U(12), U(13)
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
    return sql("SELECT md5((SELECT string_agg(t::text, '|' ORDER BY id) FROM public.transactions_bancaires t) || (SELECT string_agg(j::text, '|' ORDER BY id) FROM public.justificatifs j))")


def ligne(releve, rang, libelle='LIGNE FICTIVE', montant='-12.50'):
    return f"INSERT INTO public.operations_personnelles(releve_id,rang,date_operation,libelle,montant,banque) VALUES ('{releve}',{rang},'2026-03-05','{libelle}',{montant},'Banque fictive')"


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
          CREATE TABLE public.releves_bancaires(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nom_fichier text NOT NULL, url text NOT NULL, mois_annee text NOT NULL, banque text NOT NULL DEFAULT 'BNP Paribas', notes text, created_at timestamptz NOT NULL DEFAULT now());
          CREATE TABLE public.justificatifs(id uuid PRIMARY KEY, facture_id uuid);
          CREATE TABLE public.transactions_bancaires(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), date_operation date, libelle text, montant numeric, banque text, justificatif_id uuid, releve_id uuid);
          GRANT SELECT, INSERT, UPDATE, DELETE ON public.releves_bancaires, public.transactions_bancaires TO authenticated;
          ALTER TABLE public.releves_bancaires ENABLE ROW LEVEL SECURITY; ALTER TABLE public.transactions_bancaires ENABLE ROW LEVEL SECURITY;
          CREATE POLICY a ON public.releves_bancaires FOR ALL USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
          CREATE POLICY a ON public.transactions_bancaires FOR ALL USING (public.has_role(auth.uid(),'admin'));
          INSERT INTO public.user_roles VALUES ('{ADMIN}','admin'),('{ELEVE}','user');
          INSERT INTO public.releves_bancaires(id,nom_fichier,url,mois_annee,banque) VALUES
            ('{BOURSO}','fictif-mars.pdf','x','2026-03','Boursorama'),('{AUTRE_BOURSO}','fictif-avril.pdf','x','2026-04','Boursorama'),
            ('{SOCIETE}','fictif-societe.pdf','x','2026-03','BNP Paribas'),('{SOCIETE_LIEE}','fictif-liee.pdf','x','2026-02','BNP Paribas');
          INSERT INTO public.justificatifs VALUES ('{U(31)}',NULL);
          INSERT INTO public.transactions_bancaires(id,date_operation,libelle,montant,banque,releve_id) VALUES
            ('{U(21)}','2026-03-01','LOYER FICTIF',-1200,'Banque test',NULL),('{U(22)}','2026-02-02','ACHAT FICTIF',-30,'Banque test','{SOCIETE_LIEE}');""")
        avant = empreinte()
        sql(MIGRATION.read_text())
        sql(MIGRATION.read_text())  # rejouable sans effet
        assert empreinte() == avant
        assert sql("SELECT string_agg(type_compte, ',' ORDER BY mois_annee, banque) FROM public.releves_bancaires") == 'societe,societe,personnel,societe'
        passe('migration additive et rejouable : seul le relevé Boursorama de mars 2026 devient personnel, opérations et justificatifs identiques')

        en(ADMIN, ligne(BOURSO, 1) + '; ' + ligne(BOURSO, 2, 'LIGNE FICTIVE', '-12.50').replace('INSERT', 'INSERT'))
        assert sql('SELECT count(*) FROM public.operations_personnelles') == '2'
        passe('deux vraies lignes identiques (date, libellé, montant) sont conservées toutes les deux')
        refuse(ADMIN, ligne(BOURSO, 1), 'duplicate key')
        refuse(ADMIN, ligne(SOCIETE, 1), 'pas un relevé personnel')
        assert sql('SELECT count(*) FROM public.operations_personnelles') == '2'
        passe('un second import du même relevé et une ligne sur un relevé de la société sont refusés')

        refuse(ELEVE, ligne(BOURSO, 9), 'pas un relevé personnel')  # le relevé lui-même lui est invisible
        refuse(None, ligne(BOURSO, 9), 'permission denied')
        assert en(ELEVE, 'SELECT count(*) FROM public.operations_personnelles') == '0'
        refuse(None, 'SELECT count(*) FROM public.operations_personnelles', 'permission denied')
        refuse(ADMIN, "UPDATE public.operations_personnelles SET montant = 0", 'permission denied')
        refuse(ADMIN, "DELETE FROM public.operations_personnelles", 'permission denied')
        passe('lignes personnelles : lecture et ajout réservés aux administrateurs, ni modification ni suppression possibles')

        refuse(ADMIN, f"INSERT INTO public.transactions_bancaires(date_operation,libelle,montant,banque,releve_id) VALUES ('2026-03-05','FUITE FICTIVE',-1,'x','{BOURSO}')", 'Relevé personnel')
        refuse(ADMIN, f"UPDATE public.transactions_bancaires SET releve_id='{BOURSO}' WHERE id='{U(21)}'", 'Relevé personnel')
        en(ADMIN, f"INSERT INTO public.transactions_bancaires(date_operation,libelle,montant,banque,releve_id) VALUES ('2026-03-06','SOCIETE FICTIVE',-2,'x','{SOCIETE}'),('2026-03-07','SANS RELEVE',-3,'x',NULL)")
        en(ADMIN, f"UPDATE public.transactions_bancaires SET libelle='LOYER FICTIF' WHERE id='{U(21)}'")
        passe('aucune opération de la société ne peut être rattachée à un relevé personnel ; les autres écritures passent comme avant')

        refuse(ADMIN, f"UPDATE public.releves_bancaires SET type_compte='societe' WHERE id='{BOURSO}'", 'lignes personnelles')
        refuse(ADMIN, f"UPDATE public.releves_bancaires SET type_compte='personnel' WHERE id='{SOCIETE_LIEE}'", 'comptabilité de la société')
        refuse(ADMIN, f"UPDATE public.releves_bancaires SET type_compte='autre' WHERE id='{AUTRE_BOURSO}'", 'type_compte_valide')
        en(ADMIN, f"UPDATE public.releves_bancaires SET type_compte='personnel' WHERE id='{AUTRE_BOURSO}'")
        en(ADMIN, f"UPDATE public.releves_bancaires SET type_compte='societe', notes='note fictive' WHERE id='{AUTRE_BOURSO}'")
        en(ADMIN, f"UPDATE public.releves_bancaires SET notes='autre note' WHERE id='{BOURSO}'")
        refuse(ADMIN, f"DELETE FROM public.releves_bancaires WHERE id='{BOURSO}'", 'operations_personnelles_releve_id_fkey')
        passe('changement de type refusé dès que des lignes de l\'autre type existent ; un relevé personnel avec des lignes ne se supprime pas')

        sql(f"DELETE FROM public.transactions_bancaires WHERE libelle IN ('SOCIETE FICTIVE','SANS RELEVE')")
        assert empreinte() == avant
        passe('après tous les essais : opérations et justificatifs d\'origine identiques')
        print(f'{len(OK)} contrôles PASS')
    finally:
        subprocess.run(AS_USER + [PG_CTL, '-D', TMP + '/data', '-m', 'immediate', 'stop'], env=ENV, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        shutil.rmtree(TMP, ignore_errors=True)


if __name__ == '__main__':
    main()
