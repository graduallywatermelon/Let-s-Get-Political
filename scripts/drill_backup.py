#!/usr/bin/env python3
"""Proves a backup is actually a backup.

Loads the newest dump in server/backup into a scratch database, counts every table in the live
floor and in the copy, says whether they agree, then drops the scratch database again.

    python scripts/drill_backup.py                      newest dump it can find
    python scripts/drill_backup.py --dump server/backup/lgp_web-20261212-1810.sql

Making a database is not something the floor's own user is allowed to do, so this reads
ADMIN_USER / ADMIN_PASS from server/.env and uses those to create and drop the scratch copy.
"""
import argparse
import glob
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENV_FILE = os.path.join(ROOT, 'server', '.env')
SCRATCH = 'lgp_web_drill'


def env_value(name, dflt=''):
    if not os.path.exists(ENV_FILE):
        return dflt
    for line in open(ENV_FILE, encoding='utf-8'):
        line = line.strip()
        if line.upper().startswith(name + '='):
            return line.split('=', 1)[1].strip().strip('"')
    return dflt


def run(cmd, sql=None, pwd=''):
    if isinstance(sql, str):
        sql = sql.encode('utf-8')
    env = dict(os.environ)
    env['MYSQL_PWD'] = pwd
    out = subprocess.run(cmd, input=sql, capture_output=True, env=env)
    text = out.stdout.decode('utf-8', 'replace')
    if out.returncode != 0:
        raise SystemExit('mysql said: ' + out.stderr.decode('utf-8', 'replace').strip())
    return text


def main():
    ap = argparse.ArgumentParser(description='restore the newest dump into a scratch database and compare')
    ap.add_argument('--dump', help='a particular .sql file, otherwise the newest one is used')
    a = ap.parse_args()

    tools = os.path.dirname(env_value('MYSQL_BIN', 'mysql')) or '.'
    mysql = os.path.join(tools, 'mysql.exe') if os.name == 'nt' else os.path.join(tools, 'mysql')
    host = env_value('DB_HOST', 'localhost')
    port = env_value('DB_PORT', '3306')
    live = env_value('DB_NAME', 'lgp_web')
    admin = env_value('ADMIN_USER', 'root')
    adminpass = env_value('ADMIN_PASS', '')

    where = a.dump or None
    if not where:
        dumps = sorted(glob.glob(os.path.join(ROOT, 'server', 'backup', live + '-*.sql')))
        if not dumps:
            print('no dumps in server\\backup. run server\\backup.bat first.')
            return 1
        where = dumps[-1]
    if not os.path.exists(where):
        print('no such file: ' + where)
        return 1

    size = os.path.getsize(where)
    print('dump    ' + os.path.basename(where) + '  (' + str(round(size / 1024.0 / 1024.0, 2)) + ' MB)')
    tail = open(where, 'rb').read()[-200:].decode('utf-8', 'replace')
    if 'Dump completed' not in tail:
        print('this dump does not end the way mysqldump ends one. it was cut off; do not trust it.')
        return 1
    print('        ends cleanly')

    base = ['-h', host, '-P', port, '-u', admin, '--default-character-set=utf8mb4', '-N', '-B']
    print('creating ' + SCRATCH + ' as ' + admin + '@' + host)
    run([mysql] + base, 'drop database if exists %s; create database %s character set utf8mb4;' % (SCRATCH, SCRATCH),
        adminpass)

    print('loading it (a few seconds on a small floor)')
    run([mysql, '-h', host, '-P', port, '-u', admin, '-D', SCRATCH, '--default-character-set=utf8mb4'],
        open(where, 'rb').read(), adminpass)

    tables = [t for t in run([mysql] + base, 'show tables from %s;' % SCRATCH, adminpass).split() if t.strip()]
    print('\n   %-22s %10s %10s' % ('table', 'live', 'restored'))
    bad = 0
    for t in tables:
        copy = run([mysql] + base, 'select count(*) from `%s`.`%s`;' % (SCRATCH, t), adminpass).strip()
        real = run([mysql] + base, 'select count(*) from `%s`.`%s`;' % (live, t), adminpass).strip()
        flag = '' if real == copy else '   <- different'
        if real != copy:
            bad += 1
        print('   %-22s %10s %10s%s' % (t, real, copy, flag))

    run([mysql] + base, 'drop database if exists %s;' % SCRATCH, adminpass)
    print('\ndropping ' + SCRATCH)
    if bad:
        print('%d table(s) disagree. that backup is not a copy of the floor as it stands.' % bad)
        return 1
    print('the restore is exact: %d tables, every count the same.' % len(tables))
    return 0


if __name__ == '__main__':
    sys.exit(main())
