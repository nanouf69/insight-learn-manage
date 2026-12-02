#!/usr/bin/env python3
"""Disposable-Postgres contract for docs/sql-revue/2026-12-02-fiche-supprimee-refus-acces.sql (no shared DB)."""
import os, subprocess, tempfile, pathlib, sys
env = {k: v for k, v in os.environ.items() if not k.startswith('PG')}
d = tempfile.mkdtemp(prefix='fsra-', dir='/tmp'); os.chown(d, 1000, 1000); port = '55433'
U = ['setpriv', '--reuid=1000', '--regid=1000', '--clear-groups']
subprocess.run(U + ['initdb', '--no-locale', '-D', d, '-A', 'trust', '-U', 'postgres'], check=True, env=env, capture_output=True)
subprocess.run(U + ['pg_ctl', '-D', d, '-l', d + '/log', '-o', f'-p {port} -k {d}', '-w', 'start'], check=True, env=env, capture_output=True)
def sql(q):
    r = subprocess.run(U + ['psql', '-h', d, '-p', port, '-U', 'postgres', '-At', '-v', 'ON_ERROR_STOP=1', '-c', q], env=env, capture_output=True, text=True)
    if r.returncode: raise SystemExit(r.stderr)
    return r.stdout.strip()
try:
    sql("""create schema auth; create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true),'')::uuid $$;
    create table public.apprenants(id uuid primary key, auth_user_id uuid, deleted_at timestamptz);
    create table public.apprenant_connexions(apprenant_id uuid, user_id uuid, started_at timestamptz, last_seen_at timestamptz, last_action_at timestamptz, ended_at timestamptz);
    insert into apprenants values ('00000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000a1',null),
      ('00000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-0000000000b1',now());
    insert into apprenant_connexions select id, auth_user_id, now(), now(), now(), null from apprenants;""")
    sql(pathlib.Path('docs/sql-revue/2026-12-02-fiche-supprimee-refus-acces.sql').read_text())
    def check(uid, fiche):
        return sql(f"set t.uid='{uid}'; select core_est_proprietaire('{fiche}')::text||est_proprietaire_apprenant('{fiche}')::text||is_current_user_apprenant('{fiche}')::text").splitlines()[-1]
    A, B = '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b'
    assert check('00000000-0000-0000-0000-0000000000a1', A) == 'truetruetrue', 'active owner keeps access'
    assert check('00000000-0000-0000-0000-0000000000b1', B) == 'falsefalsefalse', 'deleted fiche refused'
    assert check('00000000-0000-0000-0000-0000000000a1', B) == 'falsefalsefalse', 'no cross-learner access'
    assert sql("select count(*) from apprenants") == '2', 'no row removed'
    print('PASS fiche_supprimee_refus_acces (3 checks)')
finally:
    subprocess.run(U + ['pg_ctl', '-D', d, '-m', 'immediate', 'stop'], env=env, capture_output=True)
