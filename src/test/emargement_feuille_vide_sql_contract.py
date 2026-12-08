"""Feuille enregistrée avec une image vierge : archive + signature réelle. PostgreSQL jetable uniquement,
catalogue réel lu en lecture seule, données entièrement fictives, aucune écriture hébergée."""
import os, subprocess, tempfile, shutil, unittest
from pathlib import Path
AS=['setpriv','--reuid=1000','--regid=1000','--clear-groups']
A='11111111-1111-1111-1111-111111111111'; U='22222222-2222-2222-2222-222222222222'; S='33333333-3333-3333-3333-333333333333'
V1='aaaaaaaa-0000-0000-0000-000000000003'; INK='aaaaaaaa-0000-0000-0000-000000000002'
TABLES=['apprenants','sessions','session_apprenants','agenda_blocs','reservations_pratique','planning_pratique_config','emargement_regularisations','emargements_fc','emargement_dossiers_lies']
FUNCS=['presentiel_signature_valide','pratique_creneaux_planifies','est_dossier_lie_emargement','emargement_fenetre_ouverte','emargement_theorie_inscrite','emargement_pratique_matin_signe','emargement_creneaux_reels','emargement_controle_creneau','emargement_fenetres_eleve','garde_emargement_fenetre']
VIERGE='data:image/png;base64,'+'V'*300; TRACE='data:image/png;base64,'+'T'*300; NOUVELLE='data:image/png;base64,'+'N'*300
FIN='2CZqFIIAAQIECBAgQOABapcAwbzSp88AAAAASUVORK5CYII='; VIDE_CONNUE='data:image/png;base64,'+'A'*(3782-22-len(FIN))+FIN
def live(q): return subprocess.check_output(['psql','-X','-At','-v','ON_ERROR_STOP=1','-c',q],text=True).strip()
class FeuilleVide(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.dir=tempfile.mkdtemp(dir='/tmp'); os.chown(cls.dir,1000,1000); cls.env={k:v for k,v in os.environ.items() if not k.startswith('PG')}
  subprocess.run(AS+['initdb','-D',cls.dir+'/db','-U','postgres','-A','trust','--no-locale'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,env=cls.env)
  subprocess.run(AS+['pg_ctl','-D',cls.dir+'/db','-l',cls.dir+'/pg.log','-o',f'-k {cls.dir} -p 55493 -h ""','-w','start'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,env=cls.env)
  cls.sql("CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role; CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$select nullif(current_setting('test.uid',true),'')::uuid$$; CREATE FUNCTION has_role(u uuid,r text) RETURNS boolean LANGUAGE sql AS $$select false$$;")
  for t in TABLES:
   cols=live(f"select string_agg(quote_ident(attname)||' '||format_type(atttypid,atttypmod),',' order by attnum) from pg_attribute where attrelid='public.{t}'::regclass and attnum>0 and not attisdropped")
   cls.sql(f'CREATE TABLE public.{t} ({cols});')
  cls.sql("ALTER TABLE emargements_fc ADD UNIQUE(apprenant_id,date_emargement,demi_journee); ALTER TABLE emargements_fc ALTER COLUMN masque SET DEFAULT false;")
  for f in FUNCS: cls.sql(live(f"select pg_get_functiondef('public.{f}'::regproc)"))
  cls.sql('CREATE TRIGGER trg_garde_emargement_fenetre BEFORE INSERT OR UPDATE ON emargements_fc FOR EACH ROW EXECUTE FUNCTION garde_emargement_fenetre();')
  cls.sql(Path('docs/sql-revue/2026-12-08-emargement-feuille-vide.sql').read_text())
 @classmethod
 def tearDownClass(cls):
  subprocess.run(AS+['pg_ctl','-D',cls.dir+'/db','-m','immediate','stop'],capture_output=True,env=cls.env); shutil.rmtree(cls.dir,True)
 @classmethod
 def sql(cls,q,check=True): return subprocess.run(['psql','-X','-At','-h',cls.dir,'-p','55493','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-c',q],capture_output=True,text=True,check=check,env=cls.env)
 def setUp(self):
  self.sql('ALTER TABLE emargement_feuilles_vides_archive DISABLE TRIGGER USER; TRUNCATE emargement_feuilles_vides_archive,'+','.join(TABLES)+'; ALTER TABLE emargement_feuilles_vides_archive ENABLE TRIGGER USER;')
  # Élève fictif, session théorique passée (dates relatives à aujourd'hui), feuilles créées à l'heure du cours.
  self.sql(f"""INSERT INTO apprenants(id,auth_user_id,type_apprenant) VALUES('{A}','{U}','vtc');
   INSERT INTO sessions(id,type_session,date_debut,date_fin,heure_debut,heure_fin) VALUES('{S}','theorique',current_date-30,current_date-20,'09:00','16:00');
   INSERT INTO session_apprenants(apprenant_id,session_id) VALUES('{A}','{S}');
   ALTER TABLE emargements_fc DISABLE TRIGGER USER;
   INSERT INTO emargements_fc(id,apprenant_id,user_id,date_emargement,demi_journee,signature_data_url,signed_at,absent,masque) VALUES
    ('{INK}','{A}','{U}',{self.jour(0)},'matin','{TRACE}',now()-interval '30 days',false,false),
    ('{V1}','{A}','{U}',{self.jour(1)},'matin','{VIERGE}',now()-interval '29 days',false,false);
   ALTER TABLE emargements_fc ENABLE TRIGGER USER;""")
 @staticmethod
 def jour(n): return f"(select d::date from generate_series(current_date-30,current_date-20,interval '1 day') d where extract(isodow from d)<6 order by d offset {n} limit 1)"
 def etat(self): return self.sql('select md5(string_agg(to_jsonb(e)::text,\'|\' order by id)) from emargements_fc e').stdout
 def completer(self,id_=V1,image=VIERGE,sig=NOUVELLE,identite='true',check=True):
  return self.sql(f"select emargement_completer_feuille_vide('{id_}','{image}','{sig}','{U}','fictif',true,{identite})",check)
 def refus(self,**k):
  avant=self.etat(); r=self.completer(check=False,**k); self.assertNotEqual(r.returncode,0); self.assertIn('P0541',r.stderr+self.sql("select 'P0541'").stdout)
  self.assertEqual(avant,self.etat()); self.assertEqual(self.sql('select count(*) from emargement_feuilles_vides_archive').stdout.strip(),'0')
 def test_creneau_passe_prevu_et_ouvert(self):
  self.assertEqual(self.sql(f"select emargement_controle_creneau('{A}',{self.jour(1)},'matin')->>'autorise'").stdout.strip(),'true')
 def test_ancien_blocage_reproduit_sans_archive(self):
  avant=self.etat(); r=self.sql(f"update emargements_fc set signature_data_url='{NOUVELLE}' where id='{V1}'",False)
  self.assertNotEqual(r.returncode,0); self.assertIn('remplacement refusé',r.stderr); self.assertEqual(avant,self.etat())
 def test_signature_passee_debloquee_archive_et_heure_reelle(self):
  self.completer()
  self.assertEqual(self.sql(f"select (signature_data_url='{NOUVELLE}')::text||'|'||(signed_at>now()-interval '1 minute')::text||'|'||apprenant_id||'|'||user_id||'|'||(date_emargement={self.jour(1)})::text from emargements_fc where id='{V1}'").stdout.strip(),f'true|true|{A}|{U}|true')
  self.assertEqual(self.sql(f"select (ancienne_signature_data_url='{VIERGE}')::text||'|'||(ancien_signed_at<now()-interval '28 days')::text||'|'||(ancienne_ligne->>'id')||'|'||apprenant_id from emargement_feuilles_vides_archive").stdout.strip(),f'true|true|{V1}|{A}')
 def test_signature_existante_inchangee(self):
  ink=self.sql(f"select md5(to_jsonb(e)::text) from emargements_fc e where id='{INK}'").stdout; self.completer()
  self.assertEqual(ink,self.sql(f"select md5(to_jsonb(e)::text) from emargements_fc e where id='{INK}'").stdout)
  r=self.sql(f"update emargements_fc set signature_data_url='{NOUVELLE}' where id='{INK}'",False); self.assertNotEqual(r.returncode,0)
 def test_pas_de_second_remplacement(self):
  self.completer(); avant=self.etat()
  self.assertNotEqual(self.completer(sig=TRACE,check=False).returncode,0); self.assertNotEqual(self.completer(image=NOUVELLE,sig=TRACE,check=False).returncode,0)
  self.assertNotEqual(self.sql(f"update emargements_fc set signature_data_url='{TRACE}' where id='{V1}'",False).returncode,0)
  self.assertEqual(avant,self.etat()); self.assertEqual(self.sql('select count(*) from emargement_feuilles_vides_archive').stdout.strip(),'1')
 def test_image_differente_de_celle_verifiee(self): self.refus(image=TRACE)
 def test_identite_non_confirmee(self): self.refus(identite='false')
 def test_signature_invalide(self): self.refus(sig='pas-une-image')
 def test_feuille_masquee(self): 
  self.sql(f"ALTER TABLE emargements_fc DISABLE TRIGGER USER; update emargements_fc set masque=true where id='{V1}'; ALTER TABLE emargements_fc ENABLE TRIGGER USER;"); self.refus()
 def test_absence_declaree(self):
  self.sql(f"ALTER TABLE emargements_fc DISABLE TRIGGER USER; update emargements_fc set absent=true where id='{V1}'; ALTER TABLE emargements_fc ENABLE TRIGGER USER;"); self.refus()
 def test_creneau_futur_ou_hors_inscription(self):
  self.sql(f"ALTER TABLE emargements_fc DISABLE TRIGGER USER; update emargements_fc set date_emargement=current_date+5 where id='{V1}'; ALTER TABLE emargements_fc ENABLE TRIGGER USER;"); self.refus()
 def test_liste_attente(self): self.sql('update session_apprenants set liste_attente=true'); self.refus()
 def test_archive_append_only_et_droits(self):
  self.completer()
  self.assertNotEqual(self.sql("update emargement_feuilles_vides_archive set pixels_traces=0",False).returncode,0)
  self.assertNotEqual(self.sql("delete from emargement_feuilles_vides_archive",False).returncode,0)
  self.assertEqual(self.sql("select has_function_privilege('authenticated','emargement_completer_feuille_vide(uuid,text,text,uuid,text,boolean,boolean)','execute')::text||has_function_privilege('anon','emargement_completer_feuille_vide(uuid,text,text,uuid,text,boolean,boolean)','execute')::text||has_function_privilege('service_role','emargement_completer_feuille_vide(uuid,text,text,uuid,text,boolean,boolean)','execute')::text||has_table_privilege('authenticated','emargement_feuilles_vides_archive','insert')::text").stdout.strip(),'falsefalsetruefalse')
 def test_validateur_centre_faux_sur_png_vide_connu(self):
  self.assertEqual(self.sql(f"select presentiel_signature_valide('{VIDE_CONNUE}')::text||presentiel_signature_valide('{TRACE}')::text||presentiel_signature_valide('texte')::text||length('{VIDE_CONNUE}')").stdout.strip(),'falsetruefalse3782')
 def test_miroir_navigateur_identique_au_validateur(self):
  src=Path('src/lib/preuveSignatureEmargement.ts').read_text(); definition=self.sql("select pg_get_functiondef('public.presentiel_signature_valide'::regproc)").stdout
  import re
  couples=re.findall(r"\((\d+),'([^']+)'\)",definition); self.assertEqual(len(couples),4)
  for l,f in couples: self.assertIn(f"[{l}, '{f}']",src)
  self.assertEqual(len(re.findall(r"^\s*\[\d+, '",src,re.M)),4)
 def test_png_vide_connu_archive_puis_signe_au_passe(self):
  self.sql(f"ALTER TABLE emargements_fc DISABLE TRIGGER USER; update emargements_fc set signature_data_url='{VIDE_CONNUE}' where id='{V1}'; ALTER TABLE emargements_fc ENABLE TRIGGER USER;")
  r=self.sql(f"update emargements_fc set signature_data_url='{NOUVELLE}' where id='{V1}'",False); self.assertNotEqual(r.returncode,0); self.assertIn('remplacement refusé',r.stderr)
  self.completer(image=VIDE_CONNUE)
  self.assertEqual(self.sql(f"select (e.signature_data_url='{NOUVELLE}')::text||(e.signed_at>now()-interval '1 minute')::text||(a.ancienne_signature_data_url='{VIDE_CONNUE}')::text||(a.ancienne_empreinte=md5('{VIDE_CONNUE}'))::text from emargements_fc e join emargement_feuilles_vides_archive a on a.emargement_id=e.id where e.id='{V1}'").stdout.strip(),'truetruetruetrue')
  self.assertNotEqual(self.completer(image=NOUVELLE,sig=TRACE,check=False).returncode,0)
if __name__=='__main__': unittest.main()
