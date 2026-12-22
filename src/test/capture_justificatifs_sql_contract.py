"""Capture de justificatifs : règles serveur exécutées dans PostgreSQL jetable, données fictives, sans réseau."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
TMP = tempfile.mkdtemp(prefix='capture-justif-', dir='/tmp')
os.chown(TMP, 1000, 1000)
AS_USER = ['setpriv', '--reuid=1000', '--regid=1000', '--clear-groups']
ENV = {k: v for k, v in os.environ.items() if not k.startswith(('PG', 'SUPABASE', 'VITE_', 'LOVABLE_'))}
PORT = '55491'
# Le lien /usr/bin ne retrouve pas les bibliothèques de PostgreSQL : on appelle le vrai binaire.
INITDB = os.path.realpath(shutil.which('initdb'))
PG_CTL = os.path.realpath(shutil.which('pg_ctl'))
ADMIN = '00000000-0000-0000-0000-000000000001'
AUTRE = '00000000-0000-0000-0000-000000000002'
URL = 'https://exemple.test/storage/v1/object/sign/justificatifs/captures/x?token=fictif'
N = [0]
OK = []


def sql(q):
    return subprocess.check_output(['psql', '-X', '-q', '-h', TMP, '-p', PORT, '-U', 'lovable', '-d', 'postgres', '-At', '-v', 'ON_ERROR_STOP=1', '-c', q], env=ENV, text=True, stderr=subprocess.STDOUT).strip()


def en(user, q):
    return sql(f"SET ROLE authenticated; SET request.jwt.claim.sub='{user}'; {q}")


def rpc(q, user=ADMIN):
    return json.loads(en(user, f'SELECT public.{q};'))


def refuse(q, texte, user=ADMIN):
    try:
        en(user, q)
    except subprocess.CalledProcessError as e:
        assert texte in e.output, e.output
        return
    raise AssertionError('Une opération interdite a réussi : ' + texte)


def passe(nom):
    OK.append(nom)
    print('PASS', nom)


def empreinte():
    N[0] += 1
    return f'{N[0]:064x}'


def op():
    N[0] += 1
    return f'00000000-0000-0000-0000-{N[0]:012x}'


def tx(date, libelle, montant, banque='BNP Paribas', statut='non_justifie'):
    return sql(f"INSERT INTO public.transactions_bancaires(date_operation,libelle,montant,banque,statut) VALUES('{date}','{libelle}',{montant},'{banque}','{statut}') RETURNING id")


def capture(fournisseur='TOTAL ENERGIES', date='2026-03-10', ttc=54.20, devise='EUR', sens='depense', banque=None, lire=True):
    h = empreinte()
    chemin = f'captures/{h}.jpg'
    sql(f"INSERT INTO storage.objects(bucket_id,name) VALUES('justificatifs','{chemin}')")
    b = 'NULL' if banque is None else f"'{banque}'"
    r = rpc(f"capture_justificatif_creer('{op()}','{h}','{chemin}',NULL,'{URL}','ticket fictif.jpg','image/jpeg',1200,{b})")
    cid = r['capture_id']
    if lire:
        assert rpc(f"capture_justificatif_reserver_analyse('{cid}')")['reservee'] is True
        res = json.dumps({'fournisseur': fournisseur, 'date_piece': date, 'montant_ttc': ttc, 'montant_ht': None, 'devise': devise, 'sens': sens, 'tva_lignes': [], 'categorie': 'carburant', 'lisibilite': 'bonne'}).replace("'", "''")
        rpc(f"capture_justificatif_enregistrer_analyse('{cid}','{res}'::jsonb,'modele-fictif')")
    return cid


def etat_tx(tid):
    return sql(f"SELECT coalesce(justificatif_id::text,'-')||'|'||statut FROM public.transactions_bancaires WHERE id='{tid}'")


def main():
    subprocess.run(AS_USER + [INITDB, '-D', TMP + '/data', '-A', 'trust', '--no-locale', '-U', 'lovable'], env=ENV, check=True, stdout=subprocess.DEVNULL)
    subprocess.run(AS_USER + [PG_CTL, '-D', TMP + '/data', '-l', TMP + '/pg.log', '-o', f'-k {TMP} -p {PORT} -h ""', '-w', 'start'], env=ENV, check=True, stdout=subprocess.DEVNULL)
    try:
        sql('''CREATE SCHEMA auth; CREATE SCHEMA storage; CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
          GRANT USAGE ON SCHEMA public, auth TO authenticated, anon, service_role;
          CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub', true),'')::uuid$$;
          CREATE TYPE public.app_role AS ENUM ('admin','moderator','user');
          CREATE TABLE public.user_roles(user_id uuid, role public.app_role);
          CREATE FUNCTION public.has_role(_user_id uuid,_role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=_role)$$;
          CREATE TABLE storage.objects(bucket_id text, name text);
          CREATE TABLE public.justificatifs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nom_fichier text NOT NULL, url text NOT NULL, montant_ttc numeric, date_operation date, categorie text, fournisseur text, description text, statut text NOT NULL DEFAULT 'a_traiter', facture_id uuid, notes text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
          CREATE TABLE public.transactions_bancaires(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), date_operation date NOT NULL, libelle text NOT NULL, montant numeric NOT NULL, solde numeric, banque text NOT NULL DEFAULT 'BNP Paribas', reference text, categorie text, fournisseur_client text, notes text, statut text NOT NULL DEFAULT 'non_justifie', justificatif_id uuid REFERENCES public.justificatifs(id) ON DELETE SET NULL, source text NOT NULL DEFAULT 'import_csv', releve_id uuid, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), tva_rate numeric, montant_ht numeric, montant_tva numeric, apprenant_id uuid);
          ALTER TABLE public.justificatifs ENABLE ROW LEVEL SECURITY; ALTER TABLE public.transactions_bancaires ENABLE ROW LEVEL SECURITY;''')
        sql((ROOT / 'docs/sql-revue/2026-12-17-capture-justificatifs.sql').read_text())
        sql((ROOT / 'docs/sql-revue/2026-12-17-capture-justificatifs-categorie.sql').read_text())
        sql((ROOT / 'docs/sql-revue/2026-12-21-categorie-dons.sql').read_text())
        # Liste commune étendue par la synchronisation des catégories : seule la fonction de validité est rejouée ici.
        import re as _re
        sql(_re.search(r"CREATE OR REPLACE FUNCTION public\.capture_justificatif_categorie_valide.*?\$\$;", (ROOT / 'docs/sql-revue/2026-12-22-compta-synchro-categories.sql').read_text(), _re.S).group(0))
        sql(f"INSERT INTO public.user_roles VALUES('{ADMIN}','admin')")
        # Existant fictif, à retrouver intact à la fin.
        j_ancien = sql("INSERT INTO public.justificatifs(nom_fichier,url,statut) VALUES('ancien.pdf','https://exemple.test/a','traite') RETURNING id")
        t_ancienne = sql(f"INSERT INTO public.transactions_bancaires(date_operation,libelle,montant,statut,justificatif_id,categorie) VALUES('2026-03-11','CARTE TOTAL ENERGIES LYON',-54.20,'justifie','{j_ancien}','carburant') RETURNING id")
        temoin = sql("SELECT md5(string_agg(t::text, '|' ORDER BY id)) FROM public.transactions_bancaires t") + sql("SELECT md5(string_agg(j::text, '|' ORDER BY id)) FROM public.justificatifs j")

        # 1. Accès : administrateurs seulement, aucune écriture directe.
        h = empreinte(); chemin = f'captures/{h}.jpg'
        appel = f"SELECT public.capture_justificatif_creer('{op()}','{h}','{chemin}',NULL,'{URL}','t.jpg','image/jpeg',10,NULL);"
        refuse(appel, 'réservée aux administrateurs', user=AUTRE)
        try:
            sql('SET ROLE anon; ' + appel); raise AssertionError('anon accepté')
        except subprocess.CalledProcessError as e:
            assert 'permission denied' in e.output, e.output
        refuse("INSERT INTO public.justificatif_captures(operation_id,sha256,storage_path,nom_fichier,mime,taille,cree_par) VALUES(gen_random_uuid(),repeat('a',64),'x','x','image/jpeg',1,gen_random_uuid());", 'permission denied')
        refuse("SELECT public.capture_justificatif_associer_interne(gen_random_uuid(),gen_random_uuid(),'auto');", 'permission denied')
        assert en(AUTRE, 'SELECT count(*) FROM public.justificatif_captures') == '0'
        passe('accès réservé aux administrateurs, fonctions internes et écritures directes refusées')

        # 2. Fichier absent du stockage, format, emplacement : rien n'est enregistré.
        refuse(appel, 'Fichier introuvable dans le stockage')
        sql(f"INSERT INTO storage.objects VALUES('justificatifs','{chemin}')")
        refuse(appel.replace("'image/jpeg'", "'text/html'"), 'Format de fichier non accepté')
        refuse(appel.replace(chemin, 'captures/autre.jpg'), 'Emplacement du fichier invalide')
        refuse(appel.replace(URL, 'https://ailleurs.test/x'), 'Lien du fichier invalide')
        refuse(appel.replace(',10,NULL', ',99999999,NULL'), 'plus de 15 Mo')
        assert sql('SELECT count(*) FROM public.justificatif_captures') == '0' and sql('SELECT count(*) FROM public.justificatifs') == '1'
        passe('fichier absent ou invalide : aucun enregistrement partiel')

        # 3. Idempotence et doublon.
        o = op(); h2 = empreinte(); c2 = f'captures/{h2}.pdf'
        sql(f"INSERT INTO storage.objects VALUES('justificatifs','{c2}')")
        creer = f"capture_justificatif_creer('{o}','{h2}','{c2}',NULL,'{URL}','facture fictive.pdf','application/pdf',2048,NULL)"
        r1 = rpc(creer); r2 = rpc(creer)
        assert r1 == {'capture_id': r1['capture_id'], 'rejoue': False, 'doublon': False} and r2['rejoue'] is True and r2['capture_id'] == r1['capture_id']
        r3 = rpc(creer.replace(o, op()))
        assert r3['doublon'] is True and r3['capture_id'] == r1['capture_id']
        assert sql('SELECT count(*) FROM public.justificatif_captures') == '1' and sql('SELECT count(*) FROM public.justificatifs') == '2'
        assert sql("SELECT string_agg(action, ',' ORDER BY id) FROM public.justificatif_capture_journal") == 'capture_enregistree,doublon_refuse'
        passe('même envoi rejoué et même fichier renvoyé : une seule capture, doublon journalisé')

        # 4. Ticket conservé sans transaction, puis retrouvé après un import bancaire.
        c = capture('TOTAL ENERGIES', '2026-03-10', 54.20)
        assert rpc(f"capture_justificatif_rapprocher_auto('{c}')") == {'resultat': 'en_attente', 'raison': 'transaction_absente'}
        assert sql(f"SELECT statut FROM public.justificatifs j JOIN public.justificatif_captures k ON k.justificatif_id=j.id WHERE k.id='{c}'") == 'a_traiter'
        t = tx('2026-03-12', 'PAIEMENT CB TOTALENERGIES 1203 LYON', -54.20, statut='non_rapproche')
        jid = sql(f"SELECT justificatif_id FROM public.justificatif_captures WHERE id='{c}'")
        assert etat_tx(t) == f'{jid}|justifie'
        # Catégorie du ticket posée sur la transaction qui n'en avait pas ; HT et TVA jamais écrits.
        assert sql(f"SELECT categorie||'|'||coalesce(tva_rate::text,'-')||coalesce(montant_ht::text,'-')||coalesce(montant_tva::text,'-') FROM public.transactions_bancaires WHERE id='{t}'") == 'carburant|---'
        assert rpc('capture_justificatifs_relancer()')['associes'] == 0
        passe('ticket durable sans transaction, associé seul après import (correspondance unique et forte)')

        # 5. Annulation : état précédent rétabli, plus de proposition automatique pour cette transaction.
        ann = rpc(f"capture_justificatif_annuler_association('{c}')")
        assert ann == {'annulee': True, 'transaction_id': t, 'statut_retabli': 'non_rapproche'}, ann
        assert etat_tx(t) == '-|non_rapproche'
        assert sql(f"SELECT coalesce(categorie,'vide') FROM public.transactions_bancaires WHERE id='{t}'") == 'vide'
        assert rpc(f"capture_justificatif_rapprocher_auto('{c}')")['resultat'] == 'en_attente'
        assert rpc(f"capture_justificatif_annuler_association('{c}')")['annulee'] is False
        assert sql(f"SELECT count(*) FROM public.justificatif_captures WHERE id='{c}'") == '1'
        # Reprise manuelle possible, et rejouable sans double effet.
        assert rpc(f"capture_justificatif_associer('{c}','{t}')")['rejoue'] is False
        assert rpc(f"capture_justificatif_associer('{c}','{t}')")['rejoue'] is True
        passe('annulation réversible, ticket conservé, association manuelle idempotente')

        # 6. Jamais d'association automatique en cas de doute.
        def auto(**k):
            cid = capture(**k)
            return cid, rpc(f"capture_justificatif_rapprocher_auto('{cid}')")
        ta = tx('2026-04-02', 'CB LEROY MERLIN BRON', -80.00); tb = tx('2026-04-03', 'CB LEROY MERLIN BRON', -80.00)
        cid, r = auto(fournisseur='Leroy Merlin', date='2026-04-02', ttc=80.00)
        assert r['resultat'] == 'manuel' and r['raison'] == 'plusieurs_transactions', r
        assert etat_tx(ta).startswith('-|') and etat_tx(tb).startswith('-|')
        tc = tx('2026-05-04', 'CB XYZ 4455', -19.90)
        _, r = auto(fournisseur='Boulangerie Dupont', date='2026-05-04', ttc=19.90)
        assert r['raison'] == 'correspondance_faible' and etat_tx(tc).startswith('-|'), r
        td = tx('2026-05-20', 'CB AMAZON PAYMENTS', -30.00)
        _, r = auto(fournisseur='Amazon', date='2026-05-01', ttc=30.00)
        assert r['raison'] == 'correspondance_faible', r  # date trop éloignée
        te = tx('2026-06-02', 'VIR AMAZON REMBOURSEMENT', 45.00)
        _, r = auto(fournisseur='Amazon', date='2026-06-01', ttc=45.00)
        assert r['resultat'] == 'en_attente', r  # sens opposé : une dépense ne s'associe pas à une entrée
        _, r = auto(fournisseur='Amazon', date='2026-06-01', ttc=45.00, sens='recette')
        assert r['resultat'] == 'associe' and r['transaction_id'] == te, r
        tf = tx('2026-06-10', 'CB UBER TRIP', -25.00)
        _, r = auto(fournisseur='Uber', date='2026-06-10', ttc=25.00, devise='USD')
        assert r['raison'] == 'devise_etrangere' and etat_tx(tf).startswith('-|'), r
        tg = tx('2026-06-15', 'CB DARTY LYON', -99.00, banque='Revolut Pro')
        _, r = auto(fournisseur='Darty', date='2026-06-15', ttc=99.00, banque='BNP Paribas')
        assert r['resultat'] == 'en_attente' and etat_tx(tg).startswith('-|'), r  # autre compte
        _, r = auto(fournisseur='Darty', date='2026-06-15', ttc=99.00, banque='Revolut Pro')
        assert r['resultat'] == 'associe', r
        th = tx('2026-07-01', 'CB CARREFOUR CITY', -12.50)
        c1 = capture(fournisseur='Carrefour', date='2026-07-01', ttc=12.50); c2b = capture(fournisseur='Carrefour', date='2026-07-01', ttc=12.50)
        assert rpc(f"capture_justificatif_rapprocher_auto('{c1}')")['raison'] == 'plusieurs_tickets'
        assert etat_tx(th).startswith('-|')
        ti = tx('2026-07-05', 'CB FNAC LYON', -60.00)
        cid = capture(fournisseur=None, date='2026-07-05', ttc=60.00)
        assert rpc(f"capture_justificatif_rapprocher_auto('{cid}')")['raison'] == 'informations_incompletes'
        cid = capture(lire=False)
        assert rpc(f"capture_justificatif_rapprocher_auto('{cid}')")['raison'] == 'lecture_absente'
        passe('aucune association automatique : plusieurs transactions, fournisseur absent, date éloignée, sens, devise, compte, tickets jumeaux, lecture incomplète')

        # 7. Une transaction déjà justifiée n'est jamais reprise ; un ticket associé ne se réassocie pas.
        cid = capture(fournisseur='Total Energies', date='2026-03-11', ttc=54.20)
        assert t_ancienne not in en(ADMIN, f"SELECT string_agg(transaction_id::text, ',') FROM public.capture_justificatif_candidats('{cid}')")
        refuse(f"SELECT public.capture_justificatif_associer('{cid}','{t_ancienne}');", 'a déjà un justificatif')
        refuse(f"SELECT public.capture_justificatif_associer('{c}','{ti}');", 'déjà associé à une autre transaction')
        refuse(f"SELECT public.capture_justificatif_corriger('{c}','{{\"montant_ttc\":1}}'::jsonb);", 'annulez l')
        passe('justificatif existant jamais remplacé, ticket associé non réutilisable ni modifiable')

        # 8. Lecture automatique : une à la fois, cinq au plus, corrections manuelles conservées.
        cid = capture(lire=False)
        assert rpc(f"capture_justificatif_reserver_analyse('{cid}')")['reservee'] is True
        assert rpc(f"capture_justificatif_reserver_analyse('{cid}')") == {'reservee': False, 'raison': 'en_cours', 'analyse_statut': 'en_cours'}
        rpc(f"capture_justificatif_enregistrer_analyse('{cid}',NULL,'m','Lecture impossible')")
        refuse(f"SELECT public.capture_justificatif_enregistrer_analyse('{cid}','{{}}'::jsonb,'m');", 'Aucune lecture en cours')
        rpc(f"capture_justificatif_corriger('{cid}','{{\"fournisseur\":\"Garage Martin\",\"montant_ttc\":\"120.5\",\"devise\":\"eur\"}}'::jsonb)")
        assert rpc(f"capture_justificatif_reserver_analyse('{cid}')")['reservee'] is True
        lu = json.dumps({'fournisseur': 'AUTRE NOM', 'date_piece': '2026-08-01', 'montant_ttc': 999, 'devise': 'USD', 'tva_lignes': [{'taux': 20, 'base_ht': None, 'montant_tva': 20.08}], 'tva_a_verifier': False})
        rpc(f"capture_justificatif_enregistrer_analyse('{cid}','{lu}'::jsonb,'m')")
        assert sql(f"SELECT fournisseur||'|'||montant_ttc||'|'||devise||'|'||date_piece||'|'||coalesce(montant_ht::text,'vide')||'|'||(tva_lignes->0->>'montant_tva') FROM public.justificatif_captures WHERE id='{cid}'") == 'Garage Martin|120.50|EUR|2026-08-01|vide|20.08'
        for _ in range(3):
            assert rpc(f"capture_justificatif_reserver_analyse('{cid}',true)")['reservee'] is True
            rpc(f"capture_justificatif_enregistrer_analyse('{cid}',NULL,'m','x')")
        assert rpc(f"capture_justificatif_reserver_analyse('{cid}',true)")['raison'] == 'limite'
        refuse(f"SELECT public.capture_justificatif_corriger('{cid}','{{\"statut\":\"x\"}}'::jsonb);", 'Champ non modifiable')
        passe('lecture réservée une seule fois, plafonnée, valeurs corrigées jamais écrasées, HT/TVA jamais déduits')

        # 9. Journal et captures : aucune modification ni suppression possible.
        for q in ['DELETE FROM public.justificatif_capture_journal', "UPDATE public.justificatif_capture_journal SET action='x'", 'DELETE FROM public.justificatif_captures']:
            try:
                sql(q); raise AssertionError('accepté : ' + q)
            except subprocess.CalledProcessError as e:
                assert 'P0590' in e.output or 'ne se' in e.output, e.output
        actions = sql("SELECT string_agg(DISTINCT action, ',' ORDER BY action) FROM public.justificatif_capture_journal")
        for a in ['analyse_demarree', 'analyse_echouee', 'analyse_enregistree', 'association_auto', 'association_manuelle', 'association_annulee', 'capture_enregistree', 'correction_manuelle', 'doublon_refuse']:
            assert a in actions, (a, actions)
        passe('journal complet, non modifiable, captures non supprimables')

        # 10. Liste : statut réel lu dans les transactions ; existant intact.
        liste = rpc('capture_justificatifs_liste(100)')
        par_id = {x['id']: x for x in liste}
        assert par_id[c]['transaction']['id'] == t and par_id[c1]['transaction'] is None and par_id[c1]['nb_candidats'] == 1
        assert 'ocr_brut' not in par_id[c]
        sql(f"UPDATE public.transactions_bancaires SET justificatif_id=NULL, statut='non_justifie' WHERE id='{t}'")  # dissociation faite ailleurs
        assert {x['id']: x for x in rpc('capture_justificatifs_liste(100)')}[c]['transaction'] is None
        refuse('SELECT public.capture_justificatifs_liste(10);', 'réservée aux administrateurs', user=AUTRE)
        apres = sql(f"SELECT md5(t::text) FROM public.transactions_bancaires t WHERE id='{t_ancienne}'") + sql(f"SELECT md5(j::text) FROM public.justificatifs j WHERE id='{j_ancien}'")
        avant = sql(f"SELECT md5(string_agg(x, '|')) FROM (SELECT '{temoin}') s(x)")
        assert temoin == sql(f"SELECT md5(t::text) FROM public.transactions_bancaires t WHERE id='{t_ancienne}'") + sql(f"SELECT md5(j::text) FROM public.justificatifs j WHERE id='{j_ancien}'"), (apres, avant)
        passe('statut réel relu dans la base ; transaction et justificatif existants strictement identiques')
        # 11. Catégorie : jamais écrasée, jamais inconnue, retirée à l'annulation seulement si inchangée.
        tk = sql("INSERT INTO public.transactions_bancaires(date_operation,libelle,montant,categorie) VALUES('2026-09-02','CB SHELL LYON',-40.00,'transport') RETURNING id")
        ck = capture(fournisseur='Shell', date='2026-09-01', ttc=40.00)
        assert rpc(f"capture_justificatif_rapprocher_auto('{ck}')")['resultat'] == 'associe'
        assert sql(f"SELECT categorie FROM public.transactions_bancaires WHERE id='{tk}'") == 'transport'
        rpc(f"capture_justificatif_annuler_association('{ck}')")
        assert sql(f"SELECT categorie FROM public.transactions_bancaires WHERE id='{tk}'") == 'transport'
        cl = capture(fournisseur='Ikea', date='2026-09-10', ttc=75.00)
        rpc(f"capture_justificatif_corriger('{cl}','{{\"categorie\":\"inventee\"}}'::jsonb)")
        tl = tx('2026-09-11', 'CB IKEA ST PRIEST', -75.00)
        assert etat_tx(tl).endswith('|justifie') and sql(f"SELECT coalesce(categorie,'vide') FROM public.transactions_bancaires WHERE id='{tl}'") == 'vide'
        cm = capture(fournisseur='Decathlon', date='2026-09-15', ttc=22.00)
        rpc(f"capture_justificatif_corriger('{cm}','{{\"categorie\":\"materiel\"}}'::jsonb)")
        tm = tx('2026-09-16', 'CB DECATHLON BRON', -22.00)
        assert sql(f"SELECT categorie FROM public.transactions_bancaires WHERE id='{tm}'") == 'materiel'  # confirmée > suggérée
        sql(f"UPDATE public.transactions_bancaires SET categorie='fournitures' WHERE id='{tm}'")  # changée à la main ensuite
        rpc(f"capture_justificatif_annuler_association('{cm}')")
        assert sql(f"SELECT categorie FROM public.transactions_bancaires WHERE id='{tm}'") == 'fournitures'
        import re
        ecran = re.findall(r'value: "([a-z_]+)"', (ROOT / 'src/lib/comptabilite/categoriesRapprochement.ts').read_text())
        assert len(ecran) == 35 and len(set(ecran)) == 35 and all(sql(f"SELECT public.capture_justificatif_categorie_valide('{v}')") == 't' for v in ecran)
        assert sql("SELECT public.capture_justificatif_categorie_valide('inventee')") == 'f'
        passe('catégorie existante appliquée seulement sur transaction sans catégorie, jamais de TVA écrite, retrait prudent à l’annulation')

        # 12. Arrivée de transactions sans utilisateur (synchronisation horaire) et import jamais bloqué.
        cn = capture(fournisseur='Castorama', date='2026-10-01', ttc=18.00)
        cd = capture(fournisseur='Castorama', date='2026-10-20', ttc=33.00)
        avant = sql('SELECT count(*) FROM public.transactions_bancaires')
        sql("RESET ROLE; RESET request.jwt.claim.sub; INSERT INTO public.transactions_bancaires(date_operation,libelle,montant,source) VALUES('2026-10-02','CB CASTORAMA LYON',-18.00,'revolut_api'),('2026-10-21','CB CASTORAMA A',-33.00,'revolut_api'),('2026-10-22','CB CASTORAMA B',-33.00,'revolut_api')")
        par = {x['id']: x for x in rpc('capture_justificatifs_liste(100)')}
        assert par[cn]['transaction']['libelle'] == 'CB CASTORAMA LYON' and par[cn]['transaction']['categorie'] == 'carburant'
        assert par[cd]['transaction'] is None and par[cd]['nb_candidats'] == 2  # deux transactions possibles : validation manuelle
        sql("CREATE OR REPLACE FUNCTION public.capture_justificatifs_relancer_interne() RETURNS jsonb LANGUAGE plpgsql AS $$BEGIN RAISE EXCEPTION 'panne fictive'; END$$")
        sql("INSERT INTO public.transactions_bancaires(date_operation,libelle,montant) VALUES('2026-11-01','IMPORT MALGRE PANNE',-1)")
        assert int(sql('SELECT count(*) FROM public.transactions_bancaires')) == int(avant) + 4
        passe('synchronisation sans utilisateur : association sûre faite, doute laissé à valider, import jamais bloqué par une panne')
        print(f'{len(OK)}/12 PASS')
    finally:
        subprocess.run(AS_USER + [PG_CTL, '-D', TMP + '/data', '-m', 'immediate', 'stop'], env=ENV, stdout=subprocess.DEVNULL)


if __name__ == '__main__':
    main()
