"""Rental-only additive guard and inherited admin RLS, disposable PostgreSQL, fictional rows only."""
import os, shutil, subprocess, tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
TMP=tempfile.mkdtemp(prefix='location-pdf-',dir='/tmp');os.chown(TMP,1000,1000)
AS=['setpriv','--reuid=1000','--regid=1000','--clear-groups']
ENV={k:v for k,v in os.environ.items() if not k.startswith(('PG','SUPABASE','VITE_','LOVABLE_'))}
PORT='55498';INIT=os.path.realpath(shutil.which('initdb'));CTL=os.path.realpath(shutil.which('pg_ctl'))
ADMIN='00000000-0000-0000-0000-000000000001';ELEVE='00000000-0000-0000-0000-000000000002'
def sql(q):return subprocess.check_output(['psql','-X','-q','-h',TMP,'-p',PORT,'-U','lovable','-d','postgres','-At','-v','ON_ERROR_STOP=1','-c',q],env=ENV,text=True,stderr=subprocess.STDOUT).strip()
def en(u,q):return sql(f"SET ROLE authenticated; SET request.jwt.claim.sub='{u}'; {q}")
def refuse(u,q):
 try:en(u,q)
 except subprocess.CalledProcessError:return
 raise AssertionError('accepted forbidden operation '+q)
def main():
 subprocess.run(AS+[INIT,'-D',TMP+'/data','-A','trust','--no-locale','-U','lovable'],env=ENV,check=True,stdout=subprocess.DEVNULL)
 subprocess.run(AS+[CTL,'-D',TMP+'/data','-l',TMP+'/pg.log','-o',f'-k {TMP} -p {PORT} -h ""','-w','start'],env=ENV,check=True,stdout=subprocess.DEVNULL)
 try:
  sql('''CREATE SCHEMA auth;CREATE SCHEMA storage;CREATE ROLE authenticated;CREATE ROLE anon;CREATE ROLE service_role BYPASSRLS;
   GRANT USAGE ON SCHEMA public,auth,storage TO authenticated,anon,service_role;
   CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   CREATE TYPE app_role AS ENUM ('admin','user');
   CREATE FUNCTION has_role(u uuid,r app_role) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT u='00000000-0000-0000-0000-000000000001'::uuid AND r='admin'$$;
   CREATE TABLE documents_a_signer(id int PRIMARY KEY,modele_code text,texte_fige text,file_path text,champs jsonb,statut text,reponses jsonb);
   ALTER TABLE documents_a_signer ENABLE ROW LEVEL SECURITY;
   CREATE POLICY "Admins manage documents_a_signer" ON documents_a_signer FOR ALL USING(has_role(auth.uid(),'admin')) WITH CHECK(has_role(auth.uid(),'admin'));
   GRANT SELECT,INSERT,UPDATE,DELETE ON documents_a_signer TO authenticated,anon,service_role;
   CREATE TABLE storage.objects(id int PRIMARY KEY,bucket_id text,name text);
   ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
   CREATE POLICY "Admins read" ON storage.objects FOR SELECT TO authenticated USING(bucket_id='documents-a-signer' AND has_role(auth.uid(),'admin'));
   CREATE POLICY "Admins upload" ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='documents-a-signer' AND has_role(auth.uid(),'admin'));
   GRANT SELECT,INSERT ON storage.objects TO authenticated,anon,service_role;
   CREATE FUNCTION documents_a_signer_preuve_immuable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
    IF TG_OP='DELETE' AND OLD.modele_code IS NOT NULL THEN RAISE EXCEPTION 'conserve' USING ERRCODE='42501';END IF;
    IF TG_OP='UPDATE' AND OLD.modele_code IS NOT NULL AND OLD.statut='signe' THEN RAISE EXCEPTION 'signe immuable' USING ERRCODE='42501';END IF;
    IF TG_OP='DELETE' THEN RETURN OLD;END IF;RETURN NEW;END$$;
   CREATE TRIGGER inherited_guard BEFORE UPDATE OR DELETE ON documents_a_signer FOR EACH ROW EXECUTE FUNCTION documents_a_signer_preuve_immuable();
   INSERT INTO documents_a_signer VALUES(1,'contrat_location','fige','location/fictif/original.pdf','[]','prepare','{}'),(2,'attestation_fin_formation','texte','autre.pdf','[]','prepare','{}'),(3,NULL,NULL,'zones.pdf','[]','brouillon','{}');
   INSERT INTO storage.objects VALUES(1,'documents-a-signer','location/fictif/original.pdf');''')
  before=sql("SELECT string_agg(row_to_json(d)::text,'|' ORDER BY id) FROM documents_a_signer d")
  sql((ROOT/'docs/sql-revue/2026-12-18-location-pdf-fige.sql').read_text())
  assert sql("SELECT string_agg(row_to_json(d)::text,'|' ORDER BY id) FROM documents_a_signer d")==before
  print('PASS 1: additive guard changes zero existing rows')
  refuse(ADMIN,"UPDATE documents_a_signer SET file_path='replacement.pdf' WHERE id=1")
  refuse(ADMIN,"UPDATE documents_a_signer SET champs='[{}]' WHERE id=1")
  print('PASS 2: frozen rental path/zones cannot change')
  en(ADMIN,"UPDATE documents_a_signer SET file_path='other-unchanged-path.pdf' WHERE id=2;UPDATE documents_a_signer SET file_path='zones2.pdf' WHERE id=3")
  print('PASS 3: no interference with other document models')
  assert en(ELEVE,'SELECT count(*) FROM documents_a_signer')=='0'
  assert en(ELEVE,'SELECT count(*) FROM storage.objects')=='0'
  refuse(ELEVE,"INSERT INTO storage.objects VALUES(2,'documents-a-signer','learner.pdf')")
  refuse(ELEVE,"INSERT INTO documents_a_signer VALUES(4,'contrat_location','fake','fake.pdf','[]','prepare','{}')")
  assert sql('SET ROLE anon;SELECT count(*) FROM storage.objects')=='0'
  print('PASS 4: learner/anonymous cannot read private contract or upload/create it')
  assert en(ADMIN,'SELECT count(*) FROM documents_a_signer')=='3'
  assert en(ADMIN,'SELECT count(*) FROM storage.objects')=='1'
  en(ADMIN,"INSERT INTO storage.objects VALUES(2,'documents-a-signer','new-rental.pdf')")
  print('PASS 5: existing admin read/upload rights preserved')
  en(ADMIN,"UPDATE documents_a_signer SET statut='envoye' WHERE id=1;UPDATE documents_a_signer SET statut='signe',reponses='{\"signed_pdf_path\":\"new-signed.pdf\"}' WHERE id=1")
  refuse(ADMIN,"UPDATE documents_a_signer SET reponses='{}' WHERE id=1")
  refuse(ADMIN,'DELETE FROM documents_a_signer WHERE id=1')
  assert sql('SELECT count(*) FROM documents_a_signer')=='3'
  print('PASS 6: signature receipt allowed once, signed proof cannot change/disappear')
 finally:subprocess.run(AS+[CTL,'-D',TMP+'/data','-m','immediate','stop'],env=ENV,check=True,stdout=subprocess.DEVNULL)
main()
