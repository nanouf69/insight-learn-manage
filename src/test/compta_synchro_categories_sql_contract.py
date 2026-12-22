"""Synchronisation des catégories rapprochement ⇄ Compte de résultat et bilan : exécutée dans PostgreSQL jetable, données fictives, sans réseau."""
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / 'docs/sql-revue/2026-12-18-compta-etats-financiers.sql'
MIGRATION = ROOT / 'docs/sql-revue/2026-12-22-compta-synchro-categories.sql'
TMP = tempfile.mkdtemp(prefix='compta-synchro-', dir='/tmp')
os.chown(TMP, 1000, 1000)
AS_USER = ['setpriv', '--reuid=1000', '--regid=1000', '--clear-groups']
ENV = {k: v for k, v in os.environ.items() if not k.startswith(('PG', 'SUPABASE', 'VITE_', 'LOVABLE_'))}
PORT = '55498'
INITDB = os.path.realpath(shutil.which('initdb'))
PG_CTL = os.path.realpath(shutil.which('pg_ctl'))
U = lambda n: f'00000000-0000-0000-0000-{n:012d}'
ADMIN, ELEVE = U(1), U(2)
A, B, C, D, E, F, G = (U(n) for n in range(11, 18))
OK = []


def sql(q):
    return subprocess.check_output(['psql', '-X', '-q', '-h', TMP, '-p', PORT, '-U', 'lovable', '-d', 'postgres', '-At', '-v', 'ON_ERROR_STOP=1', '-c', q], env=ENV, text=True, stderr=subprocess.STDOUT).strip()


def en(user, q):
    if user is None:
        return sql(f"SET ROLE service_role; SET request.jwt.claim.sub=''; {q}")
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


def cat(t):
    return sql(f"SELECT coalesce(categorie,'(vide)') FROM public.transactions_bancaires WHERE id='{t}'")


def actif(t):
    return sql(f"SELECT coalesce(string_agg(coalesce(categorie,'(sans)') || ':' || (lignes->0->>'compte'), ','),'aucun') FROM public.compta_classements WHERE transaction_id='{t}' AND annule_le IS NULL")


def classer(user, op, t, compte, montant, categorie=None, date='NULL'):
    c = 'NULL' if categorie is None else f"'{categorie}'"
    return en(user, f"""SELECT public.compta_classer_categorie('{op}','{t}','[{{"compte":"{compte}","montant":"{montant}"}}]'::jsonb, {date}, NULL, 'note fictive', NULL, {c})""")


def reste():
    """Tout sauf la catégorie et la date de modification : rien d'autre ne doit jamais bouger."""
    return sql("SELECT md5((SELECT string_agg(concat_ws('|', id, date_operation, libelle, montant, banque, justificatif_id), '#' ORDER BY id) FROM public.transactions_bancaires) || (SELECT string_agg(f::text, '|' ORDER BY id) FROM public.factures f) || (SELECT string_agg(j::text, '|' ORDER BY id) FROM public.justificatifs j))")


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
          CREATE TABLE public.transactions_bancaires(id uuid PRIMARY KEY, date_operation date, libelle text, montant numeric, banque text, justificatif_id uuid, categorie text);
          GRANT SELECT, UPDATE ON public.transactions_bancaires TO authenticated, service_role;
          CREATE POLICY p ON public.transactions_bancaires FOR ALL USING (true);
          INSERT INTO public.user_roles VALUES ('{ADMIN}','admin'),('{ELEVE}','user');
          INSERT INTO public.factures VALUES ('{U(21)}','FICTIF-1','en_attente',200);
          INSERT INTO public.justificatifs VALUES ('{U(31)}',NULL);
          INSERT INTO public.transactions_bancaires VALUES
            ('{A}','2026-06-01','REPAS FICTIF',-20,'Banque test',NULL,NULL),('{B}','2026-06-02','DON FICTIF',-250,'Banque test',NULL,'virement_interne'),
            ('{C}','2026-06-03','FOURNISSEUR FICTIF',-300,'Banque test',NULL,'prestations_service'),('{D}','2026-06-04','ANCIEN REPRIS',-15,'Banque test',NULL,'CB'),
            ('{E}','2026-06-05','ANCIEN SANS CATEGORIE',-40,'Banque test',NULL,'repas'),('{F}','2026-06-06','ANCIEN NOTE INCONNUE',-60,'Banque test',NULL,NULL),
            ('{G}','2026-06-07','LOGICIEL FICTIF',-67.20,'Banque test','{U(31)}',NULL);""")
        sql(BASE.read_text())
        # Classements antérieurs à la synchronisation (même forme que les décisions réelles : la catégorie n'est que dans la note).
        for op, t, compte, montant, note in ((U(41), D, '6257', '15', 'Rattachement direct — catégorie « repas » — sans justificatif rattaché'), (U(42), E, '2183', '40', 'Rattachement direct — compte choisi à la main'), (U(43), F, '6064', '60', 'Rattachement direct — catégorie « inventee »')):
            en(ADMIN, f"""SELECT public.compta_classer('{op}','{t}','[{{"compte":"{compte}","montant":"{montant}"}}]'::jsonb, NULL, NULL, '{note}')""")
        avant = reste()
        sql(MIGRATION.read_text())
        assert cat(D) == 'repas' and actif(D) == 'repas:6257'
        assert sql(f"SELECT categorie_avant FROM public.compta_classements WHERE transaction_id='{D}'") == 'CB'
        assert cat(E) == 'repas' and actif(E) == '(sans):2183' and cat(F) == '(vide)' and actif(F) == '(sans):6064'
        assert reste() == avant
        etat = sql("SELECT md5(string_agg(c::text, '|' ORDER BY id)) FROM public.compta_classements c") + cat(D) + cat(E) + cat(F)
        sql(MIGRATION.read_text())
        assert sql("SELECT md5(string_agg(c::text, '|' ORDER BY id)) FROM public.compta_classements c") + cat(D) + cat(E) + cat(F) == etat
        passe('reprise des anciens classements : catégorie de la note reportée, ancienne valeur gardée, compte choisi à la main et note inconnue laissés tels quels ; migration rejouable sans effet')

        refuse(ELEVE, f"""SELECT public.compta_classer_categorie('{U(51)}','{A}','[{{"compte":"6257","montant":"20"}}]'::jsonb, NULL, NULL, NULL, NULL, 'repas')""", 'réservée aux administrateurs')
        refuse(ADMIN, f"""SELECT public.compta_classer_categorie('{U(51)}','{A}','[{{"compte":"6257","montant":"20"}}]'::jsonb, NULL, NULL, NULL, NULL, 'inventee')""", 'Catégorie inconnue')
        refuse(ADMIN, f"""SELECT public.compta_classer_categorie('{U(51)}','{A}','[{{"compte":"6257","montant":"12"}},{{"compte":"6064","montant":"8"}}]'::jsonb, NULL, NULL, NULL, NULL, 'repas')""", 'un seul compte')
        assert cat(A) == '(vide)' and actif(A) == 'aucun'
        c1 = classer(ADMIN, U(51), A, '6257', '20', 'repas')
        assert cat(A) == 'repas' and actif(A) == 'repas:6257'
        assert classer(ADMIN, U(51), A, '6257', '20', 'repas') == c1 and sql(f"SELECT count(*) FROM public.compta_classements WHERE transaction_id='{A}'") == '1'
        passe('États → rapprochement : classer avec une catégorie la pose sur l\'opération ; réservé aux administrateurs, catégorie inconnue refusée sans rien écrire, clic répété sans doublon')

        assert en(ADMIN, f"SELECT public.compta_classement_annuler('{c1}')") == 't'
        assert cat(A) == '(vide)' and actif(A) == 'aucun'
        c2 = classer(ADMIN, U(52), B, '6238', '250', 'dons')
        assert cat(B) == 'dons'
        en(ADMIN, f"SELECT public.compta_classement_annuler('{c2}')")
        assert cat(B) == 'virement_interne'
        passe('retrait côté États : l\'annulation rend la catégorie précédente (vide ou ancienne), le classement reste en historique')

        classer(ADMIN, U(53), A, '6257', '20', 'repas')
        en(ADMIN, f"UPDATE public.transactions_bancaires SET categorie='fournitures' WHERE id='{A}'")
        assert cat(A) == 'fournitures' and actif(A) == 'aucun'
        assert sql(f"SELECT annulation_motif FROM public.compta_classements WHERE operation_id='{U(53)}'") == 'Catégorie modifiée dans le rapprochement bancaire : « repas » → « fournitures »'
        assert sql(f"SELECT annule_par FROM public.compta_classements WHERE operation_id='{U(53)}'") == ADMIN
        passe('rapprochement → États (changement) : le classement qui portait l\'ancienne catégorie est remplacé, daté, signé, avec son motif ; la nouvelle catégorie reste')

        classer(ADMIN, U(54), A, '6064', '20', 'fournitures')
        en(ADMIN, f"UPDATE public.transactions_bancaires SET categorie=NULL WHERE id='{A}'")
        assert cat(A) == '(vide)' and actif(A) == 'aucun'
        passe('rapprochement → États (retrait) : retirer la catégorie retire le classement qui la portait')

        classer(ADMIN, U(55), A, '6257', '20', 'repas')
        en(ADMIN, f"UPDATE public.transactions_bancaires SET categorie='repas', libelle=libelle WHERE id='{A}'")
        assert actif(A) == 'repas:6257'
        en(None, f"UPDATE public.transactions_bancaires SET categorie='carburant' WHERE id='{A}'")
        en(ELEVE, f"UPDATE public.transactions_bancaires SET categorie='transport' WHERE id='{A}'")
        assert cat(A) == 'transport' and actif(A) == 'repas:6257'
        passe('même catégorie réenregistrée : rien ne bouge ; sans administrateur identifié, un classement validé n\'est jamais annulé (écart laissé visible pour revue)')

        classer(ADMIN, U(56), C, '401', '300')
        assert cat(C) == 'prestations_service' and actif(C) == '(sans):401'
        en(ADMIN, f"UPDATE public.transactions_bancaires SET categorie='honoraires' WHERE id='{C}'")
        assert actif(C) == '(sans):401'
        en(ADMIN, f"SELECT public.compta_classement_annuler(id) FROM public.compta_classements WHERE transaction_id='{C}' AND annule_le IS NULL")
        assert cat(C) == 'honoraires'
        passe('règlement d\'une facture fournisseur (401, sans catégorie) : jamais remplacé par une catégorie, donc jamais compté deux fois en charge ; son annulation ne touche pas la catégorie')

        c7 = classer(ADMIN, U(57), G, '651', '67.20', 'abonnement_logiciel', "'2026-05-31'")
        en(ADMIN, f"UPDATE public.transactions_bancaires SET categorie='telephonie' WHERE id='{G}'")
        classer(ADMIN, U(58), G, '626', '67.20', 'telephonie')
        en(ADMIN, f"SELECT public.compta_classement_annuler(id) FROM public.compta_classements WHERE transaction_id='{G}' AND annule_le IS NULL")
        assert cat(G) == 'telephonie' and sql(f"SELECT count(*) || '|' || count(annule_le) FROM public.compta_classements WHERE transaction_id='{G}'") == '2|2'
        assert sql(f"SELECT justificatif_id FROM public.transactions_bancaires WHERE id='{G}'") == U(31)
        passe('reclassements successifs sans boucle ni doublon : une seule décision active à la fois, historique complet, justificatif et opération intacts')

        assert sql("SELECT count(*) FROM (SELECT transaction_id FROM public.compta_classements WHERE annule_le IS NULL GROUP BY 1 HAVING count(*) > 1) x") == '0'
        assert reste() == avant
        ecran = re.findall(r'value: "([a-z_]+)"', (ROOT / 'src/lib/comptabilite/categoriesRapprochement.ts').read_text())
        assert len(ecran) == 35 and len(set(ecran)) == 35 and all(sql(f"SELECT public.capture_justificatif_categorie_valide('{v}')") == 't' for v in ecran)
        passe('après tous les essais : montants, libellés, dates, justificatifs et factures identiques ; liste des catégories identique à l\'écran')
        print(f'{len(OK)} contrôles PASS')
    finally:
        subprocess.run(AS_USER + [PG_CTL, '-D', TMP + '/data', '-m', 'immediate', 'stop'], env=ENV, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        shutil.rmtree(TMP, ignore_errors=True)


if __name__ == '__main__':
    main()
