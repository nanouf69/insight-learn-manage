"""Lecture des notifications de modules et des fichiers de cours : règles exécutées dans PostgreSQL jetable, données fictives, sans réseau."""
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
MIGRATION = ROOT / 'docs/sql-revue/2026-12-17-acces-supports-cours.sql'
TMP = tempfile.mkdtemp(prefix='acces-cours-', dir='/tmp')
os.chown(TMP, 1000, 1000)
AS_USER = ['setpriv', '--reuid=1000', '--regid=1000', '--clear-groups']
ENV = {k: v for k, v in os.environ.items() if not k.startswith(('PG', 'SUPABASE', 'VITE_', 'LOVABLE_'))}
PORT = '55497'
INITDB = os.path.realpath(shutil.which('initdb'))
PG_CTL = os.path.realpath(shutil.which('pg_ctl'))
U = lambda n: f'00000000-0000-0000-0000-{n:012d}'
ADMIN, VTC, TAXI, TA, VA, FC, SUPPRIME, SANS_DOSSIER = (U(i) for i in range(1, 9))
ELEVES = {'VTC': VTC, 'TAXI': TAXI, 'TA': TA, 'VA': VA, 'FC VTC': FC}
DOSSIERS_COURS = ['question-images', 'cours-images', 'cours-pdfs', 'vtc']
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


def notifs(user):
    return int(en(user, 'SELECT count(*) FROM public.module_change_notifications'))


def fichiers(user):
    return en(user, "SELECT coalesce(string_agg(bucket_id||'/'||name, ',' ORDER BY bucket_id, name),'') FROM storage.objects")


TOUS_COURS = ','.join(sorted(f'cours-fichiers/{d}/f.png' for d in DOSSIERS_COURS))


def empreinte():
    return sql("SELECT (SELECT count(*) FROM public.module_change_notifications)||'|'||(SELECT count(*) FROM storage.objects)||'|'||(SELECT count(*) FROM public.module_notification_dismissals)||'|'||(SELECT count(*) FROM public.apprenants)")


def main():
    subprocess.run(AS_USER + [INITDB, '-D', TMP + '/data', '-A', 'trust', '--no-locale', '-U', 'lovable'], env=ENV, check=True, stdout=subprocess.DEVNULL)
    subprocess.run(AS_USER + [PG_CTL, '-D', TMP + '/data', '-l', TMP + '/pg.log', '-o', f'-k {TMP} -p {PORT} -h ""', '-w', 'start'], env=ENV, check=True, stdout=subprocess.DEVNULL)
    try:
        # État « avant » : mêmes règles que la base réelle au 17/12/2026.
        sql('''CREATE SCHEMA auth; CREATE SCHEMA storage; CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
          GRANT USAGE ON SCHEMA public, auth, storage TO authenticated, anon, service_role;
          CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub', true),'')::uuid$$;
          CREATE FUNCTION storage.foldername(name text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$SELECT (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1]$$;
          CREATE TYPE public.app_role AS ENUM ('admin','moderator','user');
          CREATE TABLE public.user_roles(user_id uuid, role public.app_role);
          CREATE FUNCTION public.has_role(_user_id uuid,_role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=_role)$$;
          CREATE TABLE public.apprenants(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), auth_user_id uuid, type_apprenant text, deleted_at timestamptz);
          ALTER TABLE public.apprenants ENABLE ROW LEVEL SECURITY;
          CREATE FUNCTION public.prerequis_cours_autorise(p_apprenant uuid) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$BEGIN RETURN true; END$$;
          CREATE FUNCTION public.prerequis_cours_autorise_utilisateur() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
            SELECT public.has_role(auth.uid(), 'admin') OR EXISTS (SELECT 1 FROM public.apprenants a WHERE a.auth_user_id = auth.uid() AND a.deleted_at IS NULL AND public.prerequis_cours_autorise(a.id))$$;
          REVOKE EXECUTE ON FUNCTION public.prerequis_cours_autorise_utilisateur() FROM public, anon; GRANT EXECUTE ON FUNCTION public.prerequis_cours_autorise_utilisateur() TO authenticated, service_role;
          CREATE TABLE public.module_change_notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), module_id int NOT NULL, module_nom text NOT NULL, change_summary text NOT NULL, changed_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now());
          ALTER TABLE public.module_change_notifications ENABLE ROW LEVEL SECURITY;
          CREATE POLICY "Admins manage module_change_notifications" ON public.module_change_notifications FOR ALL USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
          CREATE POLICY "Authenticated can view module_change_notifications" ON public.module_change_notifications FOR SELECT USING (auth.uid() IS NOT NULL);
          CREATE TABLE public.module_notification_dismissals(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), apprenant_id uuid NOT NULL REFERENCES public.apprenants(id), notification_id uuid NOT NULL REFERENCES public.module_change_notifications(id));
          ALTER TABLE public.module_notification_dismissals ENABLE ROW LEVEL SECURITY;
          CREATE POLICY "Students can view own apprenant" ON public.apprenants FOR SELECT USING (auth.uid() = auth_user_id);
          CREATE POLICY "Apprenant insert own dismissals" ON public.module_notification_dismissals FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM public.apprenants a WHERE a.id = apprenant_id AND a.auth_user_id = auth.uid()));
          CREATE POLICY "Apprenant view own dismissals" ON public.module_notification_dismissals FOR SELECT USING (EXISTS (SELECT 1 FROM public.apprenants a WHERE a.id = apprenant_id AND a.auth_user_id = auth.uid()));
          CREATE TABLE storage.objects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text, name text);
          ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
          CREATE POLICY "Admins peuvent uploader des fichiers de cours" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'cours-fichiers' AND public.has_role(auth.uid(),'admin'));
          CREATE POLICY "Admins peuvent supprimer des fichiers de cours" ON storage.objects FOR DELETE USING (bucket_id = 'cours-fichiers' AND public.has_role(auth.uid(),'admin'));
          CREATE POLICY "Authenticated peuvent voir images questions" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'cours-fichiers' AND (storage.foldername(name))[1] = 'question-images');
          CREATE POLICY "Utilisateurs connectés peuvent lire les fichiers de cours" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'cours-fichiers' AND (storage.foldername(name))[1] = ANY (ARRAY['cours-images','cours-pdfs','vtc']));
          CREATE POLICY "Admins manage releves-bancaires files" ON storage.objects FOR ALL TO authenticated USING (bucket_id = 'releves-bancaires' AND public.has_role(auth.uid(),'admin')) WITH CHECK (bucket_id = 'releves-bancaires' AND public.has_role(auth.uid(),'admin'));
          GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public, storage TO authenticated, anon, service_role;''')
        sql(f'''INSERT INTO public.user_roles VALUES ('{ADMIN}','admin'),('{SANS_DOSSIER}','user'),('{VTC}','user'),('{SUPPRIME}','user');
          INSERT INTO public.apprenants(auth_user_id,type_apprenant,deleted_at) VALUES ('{VTC}','vtc-e',NULL),('{TAXI}','taxi',NULL),('{TA}','ta-e',NULL),('{VA}','va-e',NULL),('{FC}','continue-vtc',NULL),('{SUPPRIME}','vtc',now()),(NULL,'vtc',NULL);
          INSERT INTO public.module_change_notifications(module_id,module_nom,change_summary) VALUES (2,'Module fictif A','1 question modifiée'),(10,'Module fictif B','1 question ajoutée'),(35,'Examen fictif','corrigé modifié');
          INSERT INTO storage.objects(bucket_id,name) VALUES ('cours-fichiers','question-images/f.png'),('cours-fichiers','cours-images/f.png'),('cours-fichiers','cours-pdfs/f.png'),('cours-fichiers','vtc/f.png'),('cours-fichiers','fiches-revision/f.jpg'),('releves-bancaires','2026/releve-fictif.pdf'),('documents-inscription','eleve/cni-fictive.pdf');''')
        avant = empreinte()

        # AVANT : l'exposition signalée est réelle.
        assert notifs(SANS_DOSSIER) == 3 and fichiers(SANS_DOSSIER) == TOUS_COURS
        assert notifs(SUPPRIME) == 3 and fichiers(SUPPRIME) == TOUS_COURS
        passe('avant : un compte sans dossier élève lit toutes les notifications et les fichiers de cours')

        sql(MIGRATION.read_text())
        assert empreinte() == avant
        passe('correction appliquée sans aucune ligne ni fichier ajouté, modifié ou supprimé')

        # APRÈS — accès légitimes conservés.
        for nom, uid in ELEVES.items():
            assert notifs(uid) == 3, nom
            assert fichiers(uid) == TOUS_COURS, (nom, fichiers(uid))
        passe('élèves VTC, TAXI, TA, VA et FC : notifications et fichiers de cours toujours lisibles')
        assert notifs(ADMIN) == 3
        assert fichiers(ADMIN) == ','.join(sorted(TOUS_COURS.split(',') + ['releves-bancaires/2026/releve-fictif.pdf']))
        en(ADMIN, "INSERT INTO public.module_change_notifications(module_id,module_nom,change_summary) VALUES (3,'Module fictif C','ajout'); INSERT INTO storage.objects(bucket_id,name) VALUES ('cours-fichiers','question-images/nouveau.png')")
        assert notifs(ADMIN) == 4 and notifs(VTC) == 4
        passe('administrateur : lecture, ajout de notification et dépôt de fichier de cours inchangés')
        apprenant = sql(f"SELECT id FROM public.apprenants WHERE auth_user_id='{TAXI}'")
        autre = sql(f"SELECT id FROM public.apprenants WHERE auth_user_id='{VTC}'")
        notif = sql('SELECT id FROM public.module_change_notifications ORDER BY created_at LIMIT 1')
        en(TAXI, f"INSERT INTO public.module_notification_dismissals(apprenant_id,notification_id) VALUES ('{apprenant}','{notif}')")
        assert en(TAXI, 'SELECT count(*) FROM public.module_notification_dismissals') == '1'
        refuse(TAXI, f"INSERT INTO public.module_notification_dismissals(apprenant_id,notification_id) VALUES ('{autre}','{notif}')", 'row-level security')
        passe('élève : masquer une notification pour soi reste possible, jamais pour un autre')

        # APRÈS — accès excessifs fermés.
        for nom, uid in {'sans dossier élève': SANS_DOSSIER, 'dossier supprimé': SUPPRIME}.items():
            assert notifs(uid) == 0, nom
            assert fichiers(uid) == '', (nom, fichiers(uid))
        passe('compte sans dossier élève ou au dossier supprimé : plus aucune notification ni fichier de cours')
        assert notifs(None) == 0
        assert fichiers(None) == ''
        passe('visiteur non connecté : aucun accès')
        for uid in ELEVES.values():
            assert 'releves-bancaires' not in fichiers(uid) and 'documents-inscription' not in fichiers(uid) and 'fiches-revision' not in fichiers(uid)
        refuse(VTC, "INSERT INTO public.module_change_notifications(module_id,module_nom,change_summary) VALUES (9,'x','y')", 'row-level security')
        refuse(VTC, "INSERT INTO storage.objects(bucket_id,name) VALUES ('cours-fichiers','question-images/pirate.png')", 'row-level security')
        assert en(VTC, "DELETE FROM storage.objects WHERE bucket_id='cours-fichiers' RETURNING 1") == ''
        assert en(VTC, 'DELETE FROM public.module_change_notifications RETURNING 1') == ''
        assert sql("SELECT count(*) FROM storage.objects WHERE bucket_id='cours-fichiers'") == '6'
        passe('élève : comptabilité, documents d\'inscription et écritures toujours fermés')
        regles = sql("SELECT string_agg(policyname, ' | ' ORDER BY policyname) FROM pg_policies WHERE qual LIKE '%prerequis_cours_autorise_utilisateur%'")
        assert regles.count('|') == 2, regles
        assert sql("SELECT count(*) FROM pg_policies WHERE qual IN ('(auth.uid() IS NOT NULL)','true') AND tablename IN ('module_change_notifications','objects')") == '0'
        passe('les trois règles de lecture passent par la garde des cours')
        print(f'{len(OK)} contrôles PASS')
    finally:
        subprocess.run(AS_USER + [PG_CTL, '-D', TMP + '/data', '-m', 'immediate', 'stop'], env=ENV, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        shutil.rmtree(TMP, ignore_errors=True)


if __name__ == '__main__':
    main()
