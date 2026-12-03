#!/usr/bin/env python3
"""Correction v2 des relevés gelés : PostgreSQL jetable, données synthétiques (profils Moser/GHOMRANI/MASUDI)."""
import os, pathlib, shutil, socket, subprocess, tempfile
ROOT = pathlib.Path(__file__).resolve().parents[2]
ENV = {k: v for k, v in os.environ.items() if not k.startswith("PG")}
TMP = tempfile.mkdtemp(prefix="releve-v2-", dir="/tmp"); os.chown(TMP, 1000, 1000)
with socket.socket() as s:
    s.bind(("127.0.0.1", 0)); PORT = str(s.getsockname()[1])
U = ["setpriv", "--reuid=1000", "--regid=1000", "--clear-groups"]
def sql(q, err=None):
    r = subprocess.run(U + ["psql", "-h", TMP, "-p", PORT, "-U", "postgres", "-At", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose", "-c", q], env=ENV, capture_output=True, text=True)
    if err is not None:
        assert r.returncode != 0 and err in r.stderr, f"attendu {err}: {r.stdout} {r.stderr}"; return ""
    assert r.returncode == 0, r.stderr
    return r.stdout.strip()
MOSER, GHOM, MAS = ("00000000-0000-0000-0000-00000000000%d" % i for i in (1, 2, 3))
started = False
try:
    subprocess.run(U + ["initdb", "-D", TMP + "/db", "-A", "trust", "--no-locale", "-U", "postgres"], check=True, env=ENV, capture_output=True)
    subprocess.run(U + ["pg_ctl", "-D", TMP + "/db", "-l", TMP + "/pg.log", "-o", f"-k {TMP} -p {PORT} -h ''", "-w", "start"], check=True, env=ENV, capture_output=True)
    started = True
    sql("""CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE TABLE edof_fin_formation(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), apprenant_id uuid, mis_fin_formation boolean, created_at timestamptz DEFAULT now());
    CREATE TABLE releve_jalons_fin_acces(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), apprenant_id uuid, version int, fin_acces date, nature text, historique_prouve boolean, contenu jsonb, sources jsonb DEFAULT '{}', remplace_id uuid, methode_version text, modules_modifies_apres_fin int);
    CREATE TABLE releve_jalons_calcul_fige(gel_id uuid, calcul jsonb, methode text, code_ref text, base_gel_id uuid);
    CREATE TABLE releve_jalons_corrections(id uuid DEFAULT gen_random_uuid(), apprenant_id uuid, gel_original_id uuid, gel_nouveau_id uuid, modules_invalides int[], motif text, preuves jsonb, taux_avant numeric, taux_apres numeric, approuve_par text);""")
    sql((ROOT / "drizzle/migrations/0342_releve_correction_progression_prouvee.sql").read_text())
    # Relevé gelé synthétique : intro 0,45 validée, module 2 (poids 22,1) validé à tort, module 4 partiel 10 %.
    lignes = '[{"moduleId":26,"poids":0.45,"progression":100,"contribution":0.45,"valide":true},{"moduleId":2,"poids":22.1,"progression":100,"contribution":22.1,"valide":true},{"moduleId":4,"poids":13.6,"progression":10,"contribution":1.36,"valide":false}]'
    for a in (MOSER, GHOM, MAS):
        sql(f"""WITH g AS (INSERT INTO releve_jalons_fin_acces(apprenant_id,version,fin_acces,nature,historique_prouve,contenu) VALUES ('{a}',1,'2026-11-30','fin_acces',true,'{{}}') RETURNING id)
        INSERT INTO releve_jalons_calcul_fige SELECT id, '{{"resultat":{{"taux":23.9,"lignes":{lignes}}}}}', 'v3', 'x', NULL FROM g""")
    sql(f"INSERT INTO edof_fin_formation(apprenant_id,mis_fin_formation) VALUES ('{MOSER}',true)")
    motif = "'Validation indue du module 2 démontrée par les tentatives'"
    preuve = """'{"modules":{"2":{"tentatives":"1/15 quiz"}}}'"""
    call = lambda a, prog, pr=preuve: f"SELECT corriger_releve_gel_bug_v2('{a}', '{prog}', {motif}, {pr}, 'Dirigeant')"
    # 1. Ancienne procédure (0 forcé) refusée.
    sql(f"SELECT corriger_releve_gel_bug('{GHOM}', ARRAY[2], {motif}, '{{\"x\":1}}', 'D')", "P0551")
    # 2. Dossier EDOF déclaré (dernier événement) : refus (profil Moser).
    sql(call(MOSER, '{"2":27.2}'), "P0550")
    # 3. Avancement absent / 100 / preuve absente : refus, jamais 0 ni 100 implicites.
    sql(call(GHOM, '{"2":null}'), "P0552"); sql(call(GHOM, '{"2":100}'), "P0552")
    sql(call(GHOM, '{"2":27.2}', """'{"modules":{}}'"""), "P0552")
    # 4. Module partiel prouvé : contribution = poids × avancement, autres lignes intactes, arrondi 0,1.
    r = sql(call(GHOM, '{"2":27.2}'))
    assert '"taux_apres": 7.8' in r, r  # 0.45 + 22.1*0.272=6.0112 + 1.36 = 7.8212 -> 7.8
    assert sql(f"SELECT count(*) FROM releve_jalons_fin_acces WHERE apprenant_id='{GHOM}'") == "2"
    assert sql(f"SELECT calcul->'resultat'->>'taux' FROM releve_jalons_calcul_fige c JOIN releve_jalons_fin_acces g ON g.id=c.gel_id WHERE g.apprenant_id='{GHOM}' AND version=1") == "23.9"
    # 5. Annulation EDOF auditée (dernier événement = false) : correction possible ; module partiel non validé refusé.
    sql(f"INSERT INTO edof_fin_formation(apprenant_id,mis_fin_formation,created_at) VALUES ('{MOSER}',false, now()+interval '1 s')")
    sql(call(MOSER, '{"4":10}', """'{"modules":{"4":{"x":1}}}'"""), "non validé")
    assert '"taux_apres": 7.8' in sql(call(MOSER, '{"2":27.2}'))
    # 6. MASUDI (aucun bug démontré) : rien n'est corrigé sans appel.
    assert sql(f"SELECT count(*) FROM releve_jalons_fin_acces WHERE apprenant_id='{MAS}'") == "1"
    print("CONTRAT OK : 6 scénarios")
finally:
    if started: subprocess.run(U + ["pg_ctl", "-D", TMP + "/db", "-m", "immediate", "stop"], env=ENV, capture_output=True)
    shutil.rmtree(TMP, ignore_errors=True)
