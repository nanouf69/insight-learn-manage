#!/usr/bin/env python3
"""Annulation EDOF : migration réelle sur PostgreSQL jetable, données synthétiques uniquement."""
import os
import pathlib
import shutil
import socket
import subprocess
import tempfile

ROOT = pathlib.Path(__file__).resolve().parents[2]
ENV = {k: v for k, v in os.environ.items() if not k.startswith("PG")}
TMP = tempfile.mkdtemp(prefix="edof-annulation-", dir="/tmp")
os.chown(TMP, 1000, 1000)
with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    PORT = str(sock.getsockname()[1])
AS_USER = ["setpriv", "--reuid=1000", "--regid=1000", "--clear-groups"]
ADMIN = "00000000-0000-0000-0000-0000000000a1"
USER = "00000000-0000-0000-0000-0000000000b1"
APPRENANT = "00000000-0000-0000-0000-0000000000c1"
STARTED = False


def command(*args):
    return subprocess.run(AS_USER + list(args), env=ENV, capture_output=True, text=True)


def sql(query, expected_error=None):
    result = command("psql", "-h", TMP, "-p", PORT, "-U", "postgres", "-At", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose", "-c", query)
    if expected_error is not None:
        assert result.returncode != 0, f"Refus attendu {expected_error}, commande acceptée"
        assert expected_error in result.stderr, f"Erreur attendue {expected_error}, obtenue : {result.stderr}"
        return ""
    if result.returncode:
        raise AssertionError(result.stderr)
    return result.stdout.strip()


def apply_file(path):
    result = command("psql", "-h", TMP, "-p", PORT, "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-f", str(path))
    if result.returncode:
        raise AssertionError(result.stderr)


def as_role(role, uid, statement, expected_error=None):
    result = sql(f"SET ROLE {role}; SELECT set_config('t.uid', '{uid}', false); {statement}", expected_error)
    return result.splitlines()[-1] if result else result


try:
    subprocess.run(AS_USER + ["initdb", "-D", TMP + "/db", "-A", "trust", "--no-locale", "-U", "postgres"], check=True, env=ENV, capture_output=True)
    subprocess.run(AS_USER + ["pg_ctl", "-D", TMP + "/db", "-l", TMP + "/pg.log", "-o", f"-k {TMP} -p {PORT} -h ''", "-w", "start"], check=True, env=ENV, capture_output=True)
    STARTED = True
    sql("""
      CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('t.uid', true), '')::uuid $$;
      CREATE TYPE public.app_role AS ENUM ('admin', 'moderator', 'user');
      CREATE TABLE public.user_roles(user_id uuid NOT NULL, role public.app_role NOT NULL);
      ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
      CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
        SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=_role)
      $$;
      GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;
      CREATE TABLE public.apprenants(id uuid PRIMARY KEY);
      CREATE TABLE public.releve_jalons_fin_acces(
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), apprenant_id uuid, version integer,
        fin_acces date, nature text, historique_prouve boolean, contenu jsonb, sources jsonb,
        remplace_id uuid, methode_version text, modules_modifies_apres_fin integer
      );
      CREATE TABLE public.releve_jalons_calcul_fige(gel_id uuid, calcul jsonb, methode text, code_ref text, base_gel_id uuid);
      CREATE TABLE public.releve_jalons_corrections(
        apprenant_id uuid, gel_original_id uuid, gel_nouveau_id uuid, modules_invalides integer[],
        motif text, preuves jsonb, taux_avant numeric, taux_apres numeric, approuve_par text
      );
      INSERT INTO public.user_roles VALUES ('00000000-0000-0000-0000-0000000000a1', 'admin'), ('00000000-0000-0000-0000-0000000000b1', 'user');
      INSERT INTO public.apprenants VALUES ('00000000-0000-0000-0000-0000000000c1');
    """)
    apply_file(ROOT / "drizzle/migrations/0165_edof_fin_formation.sql")
    apply_file(ROOT / "drizzle/migrations/0341_annulation_validation_edof_crm.sql")
    sql(f"INSERT INTO public.edof_fin_formation(apprenant_id,mis_fin_formation,commentaire,created_by) VALUES ('{APPRENANT}',true,'Validation initiale','{ADMIN}')")

    as_role("authenticated", USER, f"SELECT public.annuler_validation_edof('{APPRENANT}','Statut erroné','jamais_declaree')", "42501")
    assert sql(f"SELECT count(*) FROM public.edof_fin_formation WHERE apprenant_id='{APPRENANT}'") == "1"
    assert as_role("authenticated", USER, f"SELECT count(*) FROM public.edof_fin_formation WHERE apprenant_id='{APPRENANT}'") == "0"
    as_role("authenticated", USER, f"INSERT INTO public.edof_fin_formation(apprenant_id,mis_fin_formation) VALUES ('{APPRENANT}',false)", "42501")
    as_role("anon", USER, f"SELECT public.annuler_validation_edof('{APPRENANT}','Statut erroné','jamais_declaree')", "permission denied")
    as_role("authenticated", ADMIN, f"SELECT public.annuler_validation_edof('{APPRENANT}','','jamais_declaree')", "22023")
    as_role("authenticated", ADMIN, f"SELECT public.annuler_validation_edof('{APPRENANT}','Statut erroné','')", "22023")
    as_role("authenticated", ADMIN, f"INSERT INTO public.edof_fin_formation(apprenant_id,mis_fin_formation) VALUES ('{APPRENANT}',false)", "42501")
    assert sql(f"SELECT count(*) FROM public.edof_fin_formation WHERE apprenant_id='{APPRENANT}'") == "1"

    sql(f"""
      INSERT INTO public.releve_jalons_fin_acces(apprenant_id,version,fin_acces,nature,historique_prouve,contenu,sources,methode_version,modules_modifies_apres_fin)
      VALUES ('{APPRENANT}',1,'2026-11-30','fin_acces',true,'{{}}','{{}}','gel-v3',0);
      INSERT INTO public.releve_jalons_calcul_fige
      SELECT id, '{{"resultat":{{"taux":22.6,"lignes":[{{"moduleId":2,"valide":true,"progression":100,"contribution":22.1}},{{"moduleId":26,"valide":true,"progression":100,"contribution":0.5}}]}}}}', 'gel-v3', 'initial', NULL
      FROM public.releve_jalons_fin_acces WHERE apprenant_id='{APPRENANT}';
    """)
    resultat = as_role("authenticated", ADMIN, f"SELECT public.annuler_validation_edof('{APPRENANT}','Statut saisi par erreur','jamais_declaree')")
    assert '"mis_fin_formation": false' in resultat and '"ancien_etat": true' in resultat
    ligne = sql(f"SELECT mis_fin_formation||'|'||ancien_etat||'|'||confirmation_portail||'|'||commentaire||'|'||created_by FROM public.edof_fin_formation WHERE apprenant_id='{APPRENANT}' ORDER BY created_at DESC,id DESC LIMIT 1")
    assert ligne == f"false|true|jamais_declaree|Statut saisi par erreur|{ADMIN}"
    assert sql(f"SELECT count(*) FROM public.releve_jalons_fin_acces WHERE apprenant_id='{APPRENANT}'") == "1", "L'annulation ne doit créer aucune correction de jalon"
    as_role("authenticated", ADMIN, f"SELECT public.annuler_validation_edof('{APPRENANT}','Répétition','jamais_declaree')", "P0551")
    assert sql(f"SELECT count(*) FROM public.edof_fin_formation WHERE apprenant_id='{APPRENANT}'") == "2"

    correction = as_role("service_role", ADMIN, f"SELECT public.corriger_releve_gel_bug('{APPRENANT}',ARRAY[2],'Validation indue prouvée','{{\"preuve\":\"synthétique\"}}','Dirigeant')")
    assert '"taux_avant": 22.6' in correction and '"taux_apres": 0.5' in correction
    assert sql(f"SELECT count(*) FROM public.releve_jalons_fin_acces WHERE apprenant_id='{APPRENANT}'") == "2"
    as_role("authenticated", ADMIN, f"INSERT INTO public.edof_fin_formation(apprenant_id,mis_fin_formation) VALUES ('{APPRENANT}',true)")
    as_role("service_role", ADMIN, f"SELECT public.corriger_releve_gel_bug('{APPRENANT}',ARRAY[26],'Nouvelle tentative','{{\"preuve\":\"synthétique\"}}','Dirigeant')", "P0550")

    sql(f"UPDATE public.edof_fin_formation SET commentaire='réécriture' WHERE apprenant_id='{APPRENANT}'", "42501")
    sql(f"DELETE FROM public.edof_fin_formation WHERE apprenant_id='{APPRENANT}'", "42501")
    assert sql(f"SELECT count(*) FROM public.edof_fin_formation WHERE apprenant_id='{APPRENANT}'") == "3"
    print("PASS edof_annulation_sql_contract : droits, confirmations, motif, append-only, aucun déblocage automatique, dernier statut EDOF et correction séparée")
finally:
    if STARTED:
        subprocess.run(AS_USER + ["pg_ctl", "-D", TMP + "/db", "-m", "immediate", "stop"], env=ENV, capture_output=True)
    shutil.rmtree(TMP, ignore_errors=True)
