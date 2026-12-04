"""Archives CPF : règles réellement exécutées sur PostgreSQL jetable, aucune écriture réelle."""
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
sys.dont_write_bytecode = True
from facture_commune_sql_contract import TMP, ENV, AS_USER, PORT, ROOT, ADMIN, A, sql, refuse

def insertion(user=ADMIN, debut='2026-01-01', fin='2026-11-30', contenu='NUMERO_DOSSIER;NUMERO_FACTURE', siret='82346156100016'):
    return f"SET ROLE authenticated; SET request.jwt.claim.sub='{user}'; INSERT INTO public.cpf_exports(societe,siret,periode_debut,periode_fin,nom_fichier,csv_original) VALUES('Centre TEST','{siret}','{debut}','{fin}','test.csv','{contenu}') RETURNING id;"

def main():
    subprocess.run(AS_USER+['initdb','-D',TMP+'/data','-A','trust','--no-locale','-E','UTF8','-U','lovable'],env=ENV,check=True,stdout=subprocess.DEVNULL)
    subprocess.run(AS_USER+['pg_ctl','-D',TMP+'/data','-l',TMP+'/pg.log','-o',f'-k {TMP} -p {PORT} -h ""','-w','start'],env=ENV,check=True,stdout=subprocess.DEVNULL)
    try:
        sql('''CREATE SCHEMA auth; CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role BYPASSRLS;
        GRANT USAGE ON SCHEMA public,auth TO authenticated,anon,service_role;
        CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
        CREATE TYPE public.app_role AS ENUM ('admin','user','moderator');
        CREATE TABLE public.user_roles(user_id uuid,role public.app_role);
        CREATE FUNCTION public.has_role(_user_id uuid,_role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=_role)$$;
        CREATE TABLE public.factures(id int, numero text, montant numeric); INSERT INTO public.factures VALUES(1,'000123',900);
        CREATE TABLE public.facture_paiements(id int,montant numeric); INSERT INTO public.facture_paiements VALUES(1,100);''')
        for f in ['0349_cpf_exports_controle_lecture_seule.sql','0350_cpf_exports_originaux_immuables.sql']:
            sql((ROOT/'drizzle/migrations'/f).read_text())
        sql(f"INSERT INTO public.user_roles VALUES('{ADMIN}','admin')")
        before=sql('SELECT row_to_json(f) FROM public.factures f')+sql('SELECT row_to_json(p) FROM public.facture_paiements p')
        refuse(insertion(user=A),'row-level security')
        refuse('SET ROLE anon; SELECT * FROM public.cpf_exports','permission denied')
        refuse(insertion(siret='000123'),'check constraint')
        refuse(insertion(debut='2026-12-01',fin='2026-01-01'),'check constraint')
        refuse(insertion(fin='2027-01-01'),'check constraint')
        refuse(insertion(contenu=''),'check constraint')
        fid=sql(insertion())
        assert fid
        assert sql(f"SELECT created_by FROM public.cpf_exports WHERE id='{fid}'")==ADMIN
        assert sql(f"SELECT csv_original FROM public.cpf_exports WHERE id='{fid}'")=='NUMERO_DOSSIER;NUMERO_FACTURE'
        assert sql(f"SET ROLE authenticated; SET request.jwt.claim.sub='{A}'; SELECT count(*) FROM public.cpf_exports")=='0'
        assert sql(f"SET ROLE authenticated; SET request.jwt.claim.sub='{ADMIN}'; SELECT count(*) FROM public.cpf_exports")=='1'
        refuse(insertion(),'duplicate key')
        # Même source, période chevauchante : original supplémentaire autorisé.
        sql(insertion(debut='2026-05-01'))
        sql(insertion(siret='11111111111111'))
        assert sql('SELECT count(*) FROM public.cpf_exports')=='3'
        refuse(f"SET ROLE authenticated; SET request.jwt.claim.sub='{ADMIN}'; UPDATE public.cpf_exports SET societe='AUTRE' WHERE id='{fid}'",'permission denied')
        refuse(f"UPDATE public.cpf_exports SET societe='AUTRE' WHERE id='{fid}'",'conservés')
        refuse(f"SET ROLE service_role; DELETE FROM public.cpf_exports WHERE id='{fid}'",'conservés')
        def concurrent(_):
            try:
                return ('ok',sql(insertion(contenu='concurrence')))
            except subprocess.CalledProcessError as e:
                assert 'duplicate key' in e.output,e.output
                return ('duplicate','')
        with ThreadPoolExecutor(max_workers=2) as pool:
            result=list(pool.map(concurrent,[1,2]))
        assert sorted(r[0] for r in result)==['duplicate','ok'],result
        assert sql('SELECT row_to_json(f) FROM public.factures f')+sql('SELECT row_to_json(p) FROM public.facture_paiements p')==before
        print('PASS : 17 contrôles SQL exécutés, admin/élève/anon, SIRET/période, original relu, immutabilité admin/service, concurrence et factures/paiements inchangés.')
    finally:
        subprocess.run(AS_USER+['pg_ctl','-D',TMP+'/data','-m','immediate','stop'],env=ENV,check=False,stdout=subprocess.DEVNULL)

if __name__=='__main__': main()