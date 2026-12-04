"""Rapprochement CMA : SQL exécuté sur cluster jetable, jamais sur les dossiers réels."""
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
sys.dont_write_bytecode = True
from facture_commune_sql_contract import TMP, ENV, AS_USER, PORT, ROOT, ADMIN, A, B, C, F, sql, refuse

def appel(ancien=A, revision=0, dest=B, op='00000000-0000-0000-0000-000000000081', user=ADMIN):
    return f"SET ROLE authenticated; SET request.jwt.claim.sub='{user}'; SELECT public.cma_corriger_rattachement('{F}','{ancien}',{revision},'{dest}','{op}');"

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
        CREATE TABLE public.apprenants(id uuid PRIMARY KEY,nom text,prenom text,deleted_at timestamptz);''')
        sql((ROOT/'drizzle/migrations/0169_cma_planning_lignes.sql').read_text())
        sql((ROOT/'drizzle/migrations/0170_cma_planning_attente.sql').read_text())
        sql((ROOT/'drizzle/migrations/0351_cma_rattachement_correction.sql').read_text())
        sql((ROOT/'drizzle/migrations/0352_cma_corrections_indexes.sql').read_text())
        sql(f"INSERT INTO public.user_roles VALUES('{ADMIN}','admin'); INSERT INTO public.apprenants VALUES('{A}','DUPONT','Paul',NULL),('{B}','DUPONT','Luc',NULL),('{C}','MARTIN','Paul',NULL); INSERT INTO public.cma_planning_lignes(id,apprenant_id,date_examen,heure,filiere,nom_pdf,prenom_pdf) VALUES('{F}','{A}','2026-12-21','10:15','TAXI','DUPONT','Paul');")
        before=sql('SELECT row_to_json(l) FROM public.cma_planning_lignes l')+sql('SELECT jsonb_agg(a ORDER BY id) FROM public.apprenants a')
        refuse(appel(user=A),'Réservé')
        refuse("SET ROLE anon; SELECT * FROM public.cma_planning_effectif",'permission denied')
        assert sql(f"SET ROLE authenticated; SET request.jwt.claim.sub='{A}'; SELECT count(*) FROM public.cma_planning_effectif")=='0'
        refuse(appel(ancien=B),'modifié depuis')
        refuse(appel(dest=A),'déjà rattachée')
        event=sql(appel())
        assert sql(appel())==event
        assert sql('SELECT count(*) FROM public.cma_rattachement_corrections')=='1'
        assert sql(f"SELECT apprenant_id='{B}' AND apprenant_originel_id='{A}' AND revision=1 AND date_examen='2026-12-21' AND heure='10:15' FROM public.cma_planning_effectif")=='t'
        refuse(appel(dest=C),'déjà utilisée')
        refuse(appel(dest=C,op='00000000-0000-0000-0000-000000000082'),'modifié depuis')
        refuse(f"UPDATE public.cma_rattachement_corrections SET revision=2 WHERE id='{event}'",'Historique CMA')
        refuse(f"SET ROLE service_role; DELETE FROM public.cma_rattachement_corrections WHERE id='{event}'",'permission denied')
        refuse(f"SET ROLE authenticated; SET request.jwt.claim.sub='{ADMIN}'; INSERT INTO public.cma_rattachement_corrections(ligne_id,revision,ancien_apprenant_id,apprenant_id,operation_id) VALUES('{F}',2,'{B}','{C}',gen_random_uuid())",'permission denied')
        def concurrent(i):
            try:
                sql(appel(ancien=B,revision=1,dest=C,op=f'00000000-0000-0000-0000-00000000009{i}'))
                return 'ok'
            except subprocess.CalledProcessError as e:
                assert 'modifié depuis' in e.output,e.output
                return 'stale'
        with ThreadPoolExecutor(max_workers=2) as pool:
            assert sorted(pool.map(concurrent,[1,2]))==['ok','stale']
        assert sql('SELECT count(*) FROM public.cma_rattachement_corrections')=='2'
        assert sql(f"SELECT ancien_apprenant_id='{B}' AND apprenant_id='{C}' FROM public.cma_rattachement_corrections WHERE revision=2")=='t'
        assert sql('SELECT row_to_json(l) FROM public.cma_planning_lignes l')+sql('SELECT jsonb_agg(a ORDER BY id) FROM public.apprenants a')==before
        print('PASS : droits admin/élève/anon, CAS, idempotence, homonymes, concurrence, immutabilité ; originaux et dossiers identiques.')
    finally:
        subprocess.run(AS_USER+['pg_ctl','-D',TMP+'/data','-m','immediate','stop'],env=ENV,check=False,stdout=subprocess.DEVNULL)
if __name__=='__main__': main()