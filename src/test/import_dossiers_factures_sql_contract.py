"""Import des dossiers à facturer : règles serveur exécutées dans PostgreSQL jetable, sans réseau externe."""
import json
import os
from pathlib import Path
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
TMP = tempfile.mkdtemp(prefix='import-dossiers-', dir='/tmp')
os.chown(TMP, 1000, 1000)
AS_USER = ['setpriv', '--reuid=1000', '--regid=1000', '--clear-groups']
ENV = {k: v for k, v in os.environ.items() if not k.startswith(('PG', 'SUPABASE', 'VITE_', 'LOVABLE_'))}
PORT = '55477'
ADMIN = '00000000-0000-0000-0000-000000000001'
AUTRE = '00000000-0000-0000-0000-000000000002'
A = '00000000-0000-0000-0000-000000000011'
B = '00000000-0000-0000-0000-000000000012'
SUPPRIME = '00000000-0000-0000-0000-000000000013'
ORG = '00000000-0000-0000-0000-000000000021'
OP = '00000000-0000-0000-0000-0000000000a%d'

def sql(q):
    return subprocess.check_output(['psql', '-X', '-q', '-h', TMP, '-p', PORT, '-U', 'lovable', '-d', 'postgres', '-At', '-v', 'ON_ERROR_STOP=1', '-c', q], env=ENV, text=True, stderr=subprocess.STDOUT).strip()

def ligne(dossier='D1', montant=1099.5, apprenant=A, prestation='Formation VTC', **k):
    return {'numero_dossier': dossier, 'montant': montant, 'apprenant_id': apprenant, 'type_prestation': prestation, 'intitule': 'Formation fictive', 'date_debut': '2026-01-05', 'date_fin': '2026-01-30', **k}

def appel(lignes, op=1, user=ADMIN, org=ORG):
    payload = json.dumps(lignes).replace("'", "''")
    return f"SET ROLE authenticated; SET request.jwt.claim.sub='{user}'; SELECT public.importer_dossiers_brouillons('{OP % op}','{org}','{payload}'::jsonb);"

def refuse(q, texte):
    avant = sql('SELECT count(*) FROM public.factures')
    try:
        sql(q)
    except subprocess.CalledProcessError as e:
        assert texte in e.output, e.output
        assert sql('SELECT count(*) FROM public.factures') == avant, 'Un refus a laissé des factures partielles'
        return
    raise AssertionError('Une opération interdite a réussi : ' + texte)

def main():
    subprocess.run(AS_USER + ['initdb', '-D', TMP + '/data', '-A', 'trust', '--no-locale', '-U', 'lovable'], env=ENV, check=True, stdout=subprocess.DEVNULL)
    subprocess.run(AS_USER + ['pg_ctl', '-D', TMP + '/data', '-l', TMP + '/pg.log', '-o', f'-k {TMP} -p {PORT} -h ""', '-w', 'start'], env=ENV, check=True, stdout=subprocess.DEVNULL)
    try:
        sql('''CREATE SCHEMA auth; CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
          GRANT USAGE ON SCHEMA public, auth TO authenticated, anon, service_role;
          CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub', true),'')::uuid$$;
          CREATE TYPE public.app_role AS ENUM ('admin','moderator','user');
          CREATE TABLE public.user_roles(user_id uuid, role public.app_role);
          CREATE FUNCTION public.has_role(_user_id uuid,_role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=_role)$$;
          CREATE TABLE public.apprenants(id uuid PRIMARY KEY,nom text,prenom text,deleted_at timestamptz);
          CREATE TABLE public.organismes(id uuid PRIMARY KEY,nom text,adresse text,code_postal text,ville text,siret text,siret_complet text,email text);
          CREATE TABLE public.factures(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),numero text NOT NULL UNIQUE,date_emission date NOT NULL DEFAULT CURRENT_DATE,date_echeance date,session_id uuid,apprenant_id uuid,type_financement text NOT NULL DEFAULT 'particulier',client_nom text NOT NULL,client_adresse text,client_siret text,client_email text,montant_ht numeric NOT NULL DEFAULT 0,tva_taux numeric NOT NULL DEFAULT 20,montant_tva numeric NOT NULL DEFAULT 0,montant_ttc numeric NOT NULL DEFAULT 0,statut text DEFAULT 'en_attente',type_prestation text,lignes_apprenants jsonb NOT NULL DEFAULT '[]',created_at timestamptz NOT NULL DEFAULT now());
          ALTER TABLE public.factures ENABLE ROW LEVEL SECURITY;''')
        sql((ROOT / 'drizzle/migrations/0357_import_dossiers_factures_brouillons.sql').read_text())
        sql(f"INSERT INTO public.user_roles VALUES('{ADMIN}','admin'); INSERT INTO public.apprenants VALUES('{A}','Test','Alice',NULL),('{B}','Test','Bob',NULL),('{SUPPRIME}','Test','Chris',now()); INSERT INTO public.organismes VALUES('{ORG}',' Financeur TEST','1, rue Fictive ','00000','VILLE TEST','000','000.000.000',NULL);")

        # Refus : tout ou rien, aucune facture partielle.
        refuse(appel([ligne()], user=AUTRE), 'réservé aux administrateurs')
        refuse("SET ROLE anon; SELECT public.importer_dossiers_brouillons('%s','%s','[]'::jsonb);" % (OP % 1, ORG), 'permission denied')
        refuse(appel([]), 'Entre 1 et 500')
        refuse(appel([ligne()], org=A), 'Financeur introuvable')
        refuse(appel([ligne(), ligne('D2', montant=0)]), 'montant facturable nul')
        refuse(appel([ligne(), ligne('D2', montant=None)]), 'montant facturable absent')
        refuse(appel([ligne(), ligne('D2', montant='1099.5')]), 'montant facturable absent')
        refuse(appel([ligne(), ligne('D2', montant=10.999)]), 'montant facturable nul ou invalide')
        refuse(appel([ligne(), ligne('D2', apprenant=SUPPRIME)]), 'apprenant non rattaché')
        refuse(appel([ligne(), ligne('D2', apprenant=None)]), 'apprenant non rattaché')
        refuse(appel([ligne(), ligne('D2', prestation='Autre')]), 'prestation non déterminée')
        refuse(appel([ligne(), ligne('D1', apprenant=B)]), 'plusieurs fois')
        refuse(appel([ligne(), ligne('')]), 'numéro de dossier manquant')
        assert sql('SELECT count(*) FROM public.facture_imports_dossiers') == '0'

        # Création : brouillons seulement, numéro provisoire, montant exact sans TVA.
        r = json.loads(sql(appel([ligne(), ligne('D2', montant=500, apprenant=B, prestation='Formation TAXI')])))
        assert len(r['crees']) == 2 and r['doublons'] == [], r
        assert sql("SELECT bool_and(statut='brouillon' AND numero LIKE 'BR-%' AND tva_taux=0 AND montant_tva=0 AND montant_ht=montant_ttc AND type_financement='professionnel' AND client_nom=' Financeur TEST' AND client_adresse='1, rue Fictive , 00000, VILLE TEST' AND client_siret='000.000.000' AND client_email IS NULL AND date_echeance=date_emission+30) FROM public.factures") == 't'
        assert sql("SELECT montant_ttc::text||'|'||type_prestation||'|'||(import_dossier->>'stagiaire')||'|'||(import_dossier->>'date_debut') FROM public.factures WHERE numero_dossier_cpf='D1'") == '1099.5|Formation VTC|Alice TEST|2026-01-05'

        # Même import rejoué (double clic, reprise réseau) : rien de plus.
        rejoue = json.loads(sql(appel([ligne(), ligne('D2', montant=500, apprenant=B, prestation='Formation TAXI')])))
        assert rejoue['rejoue'] is True and rejoue['crees'] == r['crees']
        assert sql('SELECT count(*) FROM public.factures') == '2'
        refuse(appel([ligne('D9')], user=AUTRE), 'réservé aux administrateurs')

        # Nouvel import contenant un dossier déjà présent : ignoré, le reste est créé.
        r2 = json.loads(sql(appel([ligne(), ligne('D3', apprenant=B)], op=2)))
        assert [d['numero_dossier'] for d in r2['doublons']] == ['D1'] and [c['numero_dossier'] for c in r2['crees']] == ['D3'], r2
        assert sql("SELECT count(*) FROM public.factures WHERE numero_dossier_cpf='D1'") == '1'
        # Dossier validé entre-temps : toujours un doublon. Facture annulée : nouveau brouillon possible.
        sql("UPDATE public.factures SET statut='en_attente', numero='20260001' WHERE numero_dossier_cpf='D1'")
        assert json.loads(sql(appel([ligne()], op=3)))['crees'] == []
        sql("UPDATE public.factures SET statut='annulee' WHERE numero_dossier_cpf='D1'")
        assert len(json.loads(sql(appel([ligne()], op=4)))['crees']) == 1
        assert sql("SELECT count(*) FROM public.factures WHERE statut NOT IN ('brouillon','annulee')") == '0'
        # Journal des imports : lecture admin seule, aucune écriture directe.
        assert sql(f"SET ROLE authenticated; SET request.jwt.claim.sub='{AUTRE}'; SELECT count(*) FROM public.facture_imports_dossiers") == '0'
        refuse(f"SET ROLE authenticated; SET request.jwt.claim.sub='{ADMIN}'; INSERT INTO public.facture_imports_dossiers VALUES(gen_random_uuid(),'{ADMIN}',now(),1,'{{}}')", 'permission denied')
        print('PASS import_dossiers_factures_sql_contract')
    finally:
        subprocess.run(AS_USER + ['pg_ctl', '-D', TMP + '/data', '-m', 'immediate', 'stop'], env=ENV, stdout=subprocess.DEVNULL)

if __name__ == '__main__':
    main()
