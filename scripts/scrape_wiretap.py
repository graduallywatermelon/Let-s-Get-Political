#!/usr/bin/env python3
"""Brings real dispatches into the wiretap from four desks.

    python scripts/scrape_wiretap.py                 fetch, show them, write server/seed/wiretap-live.json
    python scripts/scrape_wiretap.py --load          the same, then upsert them into mysql (lgp_web)
    python scripts/scrape_wiretap.py --only tribune --limit 5
    python scripts/scrape_wiretap.py --load --print-sql
    python scripts/scrape_wiretap.py --wipe          drop the scraped rows again

Three of the four come from rss. Reuters closed their own feeds, so that desk comes through
Google News and keeps the google link, with the label saying so. The Tribune blocks rss crawlers
(403) so that desk reads its chandigarh listing page instead.

Only the standard library is used. If this machine's python has no certificate store the fetch
falls back to curl, which does.
"""
import argparse
import hashlib
import html
import json
import os
import re
import ssl
import subprocess
import sys
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT_JSON = os.path.join(ROOT, 'server', 'seed', 'wiretap-live.json')
ENV_FILE = os.path.join(ROOT, 'server', '.env')

AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36'

DESKS = [
    {
        'key': 'aljazeera', 'label': 'Al Jazeera', 'how': 'rss',
        'url': 'https://www.aljazeera.com/xml/rss/all.xml',
        'place': 'Doha', 'country': 'World', 'code': '',
    },
    {
        'key': 'nytimes', 'label': 'The New York Times', 'how': 'rss',
        'url': 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml',
        'place': 'New York', 'country': 'World', 'code': 'US',
    },
    {
        'key': 'reuters', 'label': 'Reuters via Google News', 'how': 'rss',
        'url': 'https://news.google.com/rss/search?q=site:reuters.com&hl=en-US&gl=US&ceid=US:en',
        'place': 'London', 'country': 'World', 'code': '', 'strip': ' - Reuters',
    },
    {
        'key': 'tribune', 'label': 'The Tribune, Chandigarh', 'how': 'html',
        'url': 'https://www.tribuneindia.com/news/chandigarh/',
        'place': 'Chandigarh', 'country': 'India \u00b7 Punjab', 'code': 'IN',
    },
]

STREET = ('protest', 'rally', 'march', 'dharna', 'demonstration', 'strike', 'clash', 'blockade',
          'sit-in', 'riot', 'crowd', 'farmers', 'students', 'unions')
BALLOT = ('election', 'electoral', 'vote', 'voter', 'ballot', 'candidate', 'poll', 'referendum',
          'mandate', 'campaign', 'party', 'parties', 'assembly seat', 'majority')

# the feeds carry sport and film as well; this is a political wiretap, so those are dropped
NOISE = ('vs ', 'premier league', 'football', 'cricket', 'tennis', 'nba', 'boxing', 'olympic',
         'ipl', 'match win', 'movie', 'film review', 'box office', 'trailer', 'song', 'celebrity',
         'horoscope', 'zodiac', 'recipe', 'game', 'tournament', 'beauty', 'fashion week')


def classify(headline):
    """the site only files dispatches under three heads: street, ballot, and the house"""
    h = headline.lower()
    for w in STREET:
        if w in h:
            return 'street'
    for w in BALLOT:
        if w in h:
            return 'vote'
    return 'house'


def clean(text):
    """tags out, entities back, spaces flat"""
    if not text:
        return ''
    t = re.sub(r'<[^>]+>', ' ', text)
    t = html.unescape(t)
    t = t.replace('\u00a0', ' ')
    return re.sub(r'\s+', ' ', t).strip()


def fetch(url, seconds=25):
    req = urllib.request.Request(url, headers={'User-Agent': AGENT, 'Accept-Language': 'en'})
    try:
        with urllib.request.urlopen(req, timeout=seconds) as res:
            return res.read().decode('utf-8', 'replace')
    except ssl.SSLError:
        return fetch_with_curl(url, seconds)
    except urllib.error.URLError as e:
        if isinstance(getattr(e, 'reason', None), ssl.SSLError):
            return fetch_with_curl(url, seconds)
        raise


def fetch_with_curl(url, seconds):
    curl = subprocess.run(['curl', '-s', '--compressed', '-L', '-m', str(seconds), '-A', AGENT, url],
                          capture_output=True)
    if curl.returncode != 0 or not curl.stdout:
        raise RuntimeError('curl could not reach it (exit %d)' % curl.returncode)
    return curl.stdout.decode('utf-8', 'replace')


def when(raw):
    if not raw:
        return datetime.now().astimezone().isoformat(timespec='seconds')
    try:
        dt = parsedate_to_datetime(raw)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone().isoformat(timespec='seconds')
    except Exception:
        return datetime.now().astimezone().isoformat(timespec='seconds')


def slug(key, url):
    return '%s-%s' % (key, hashlib.sha1(url.encode('utf-8')).hexdigest()[:12])


def rss_items(text, desk):
    try:
        root = ET.fromstring(text.encode('utf-8', 'replace'))
    except ET.ParseError as e:
        print('   ! %s: not readable xml (%s)' % (desk['label'], e))
        return []
    out = []
    for it in root.iter('item'):
        title = clean(it.findtext('title'))
        link = (it.findtext('link') or '').strip()
        if not title or not link:
            continue
        strip = desk.get('strip')
        if strip and title.endswith(strip):
            title = title[:-len(strip)].strip()
        out.append({
            'headline': title,
            'standfirst': clean(it.findtext('description'))[:400],
            'url': link,
            'filed': when(it.findtext('pubDate')),
        })
    return out


def tribune_items(text, desk):
    """their rss answers 403 to a crawler, so the chandigarh listing is read straight"""
    out = []
    seen = set()
    pattern = (r'<div class="h2-title">\s*<h2[^>]*>\s*<a[^>]+href="'
               r'(https://www\.tribuneindia\.com/news/[a-z0-9-]+/[a-z0-9-]+/?)"[^>]*>(.*?)</a>\s*</h2>(.{0,400})')
    for url, anchor, rest in re.findall(pattern, text, re.S):
        title = clean(anchor)
        if url in seen or len(title) < 28 or len(title) > 190:
            continue
        seen.add(url)
        para = re.search(r'<p[^>]*>(.*?)</p>', rest, re.S)
        out.append({'headline': title, 'standfirst': clean(para.group(1)) if para else '',
                    'url': url, 'filed': when(None)})
    return out


def is_noise(row):
    h = (' ' + row['headline'].lower() + ' ')
    for w in NOISE:
        if w in h:
            return True
    return False


def gather(desk, limit, keep_noise=False):
    try:
        body = fetch(desk['url'])
    except Exception as e:
        print('   ! %s: %s' % (desk['label'], e))
        return []
    raw = tribune_items(body, desk) if desk['how'] == 'html' else rss_items(body, desk)
    if not keep_noise:
        raw = [r for r in raw if not is_noise(r)]
    rows = []
    for r in raw[:limit]:
        lead = r['standfirst'] or r['headline']
        rows.append({
            'id': slug(desk['key'], r['url']),
            'kind': classify(r['headline'] + ' ' + lead),
            'country': desk['country'],
            'code': desk['code'],
            'place': desk['place'],
            'filed': r['filed'],
            'headline': r['headline'][:190],
            'standfirst': lead[:400],
            'body': [lead[:900]],
            'figures': [],
            'srcs': [{'label': desk['label'], 'url': r['url']}],
            'sourceKey': desk['key'],
        })
    return rows


def quote(v):
    if v is None:
        return 'null'
    s = str(v)
    s = s.replace('\\', '\\\\').replace("'", "\\'")
    s = s.replace('\n', '\\n').replace('\r', '\\r')
    return "'" + s + "'"


def sql_for(rows):
    out = ['set names utf8mb4;']
    for r in rows:
        columns = ('insert into wiretap_items(slug,kind,country,code,place,filed_label,headline,standfirst,body,'
                   + 'figures,sources,origin,source_key,filed_dt)'
                   + ' values(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)')
        keep = (' on duplicate key update headline=values(headline), standfirst=values(standfirst),'
                + ' body=values(body), filed_label=values(filed_label), filed_dt=values(filed_dt),'
                + ' kind=values(kind), fetched_dt=current_timestamp(3);')
        args = (quote(r['id']), quote(r['kind']), quote(r['country']), quote(r['code']), quote(r['place']),
                quote(r['filed']), quote(r['headline']), quote(r['standfirst']),
                quote(json.dumps(r['body'], ensure_ascii=False)), quote('[]'),
                quote(json.dumps(r['srcs'], ensure_ascii=False)), quote('scraped'), quote(r['sourceKey']),
                quote(r['filed']))
        out.append((columns + keep) % args)
    return '\n'.join(out) + '\n'


def env_value(name, fallback):
    if not os.path.exists(ENV_FILE):
        return fallback
    for line in open(ENV_FILE, encoding='utf-8'):
        line = line.strip()
        if line.upper().startswith(name + '='):
            return line.split('=', 1)[1].strip().strip('"')
    return fallback


def load_into_mysql(sql, quiet):
    mysql_bin = env_value('MYSQL_BIN', 'mysql')
    cmd = [mysql_bin, '-h', env_value('DB_HOST', 'localhost'), '-P', env_value('DB_PORT', '3306'),
           '-u', env_value('DB_USER', 'root'), '-D', env_value('DB_NAME', 'lgp_web'),
           '--default-character-set=utf8mb4']
    env = dict(os.environ)
    env['MYSQL_PWD'] = env_value('DB_PASS', '')
    run = subprocess.run(cmd, input=sql.encode('utf-8'), capture_output=True, env=env)
    if run.returncode != 0:
        print('mysql said: ' + run.stderr.decode('utf-8', 'replace').strip())
        return False
    if not quiet:
        print('   loaded into %s' % env_value('DB_NAME', 'lgp_web'))
    return True


def prune_sql(desks_rows):
    """drop the scraped rows of a desk that this run did not find again (a desk that fetched
    nothing is left alone, so a dead feed cannot empty the table)"""
    out = ['set names utf8mb4;']
    for key, rows in desks_rows.items():
        if not rows:
            continue
        slugs = ', '.join(quote(r['id']) for r in rows)
        out.append("delete c from comments c join wiretap_items w on w.id = c.target_id"
                   " where c.target_type='WIRETAP' and w.origin='scraped' and w.source_key=%s"
                   " and w.slug not in (%s);" % (quote(key), slugs))
        out.append("delete from wiretap_items where origin='scraped' and source_key=%s"
                   " and slug not in (%s);" % (quote(key), slugs))
    return '\n'.join(out) + '\n'


def wipe(quiet):
    sql = ("delete c from comments c join wiretap_items w on w.id = c.target_id"
           " where c.target_type='WIRETAP' and w.origin='scraped';"
           " delete from wiretap_items where origin='scraped';\n")
    return load_into_mysql(sql, quiet)


def main():
    ap = argparse.ArgumentParser(description='fill the wiretap from al jazeera, nytimes, reuters and the tribune')
    ap.add_argument('--load', action='store_true', help='upsert into mysql as well')
    ap.add_argument('--only', help='comma list of desks: aljazeera,nytimes,reuters,tribune')
    ap.add_argument('--limit', type=int, default=8, help='dispatches per desk (default 8)')
    ap.add_argument('--out', default=OUT_JSON, help='where to write the json')
    ap.add_argument('--print-sql', action='store_true', help='also print the sql that would run')
    ap.add_argument('--wipe', action='store_true', help='delete rows with origin=scraped and stop')
    ap.add_argument('--keep-noise', action='store_true', help='keep the sport and film items too')
    ap.add_argument('--prune', action='store_true',
                    help='also delete scraped rows of the fetched desks that this run did not find again')
    ap.add_argument('--quiet', action='store_true')
    a = ap.parse_args()

    if a.wipe:
        ok = wipe(a.quiet)
        print('scraped dispatches removed' if ok else 'wipe failed')
        return 0 if ok else 1

    wanted = [d for d in DESKS if not a.only or d['key'] in [w.strip().lower() for w in a.only.split(',')]]
    if not wanted:
        print('no desk by that name. known: ' + ', '.join(d['key'] for d in DESKS))
        return 1

    rows = []
    per_desk = {}
    for desk in wanted:
        got = gather(desk, a.limit, a.keep_noise)
        per_desk[desk['key']] = got
        rows += got
        if not a.quiet:
            print('%-26s %2d  %s' % (desk['label'], len(got), desk['url'][:56]))
            for r in got[:3]:
                print('     [%s] %s' % (r['kind'], r['headline'][:76]))

    payload = {'madeOn': datetime.now().astimezone().isoformat(timespec='seconds'), 'feed': rows}
    with open(a.out, 'w', encoding='utf-8') as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
        f.write('\n')
    if not a.quiet:
        print('\n%d dispatches -> %s' % (len(rows), a.out))

    if a.print_sql:
        print('\n' + sql_for(rows))
    if a.prune:
        sql = prune_sql(per_desk)
        if a.print_sql:
            print('\n' + sql)
        if not a.load:
            print('pruning needs --load as well')
            return 1
        if not load_into_mysql(sql, a.quiet):
            return 1
        if not a.quiet:
            print('   anything from these desks that is no longer on the feed is gone')
    if a.load:
        if not rows:
            print('nothing to load')
            return 1
        return 0 if load_into_mysql(sql_for(rows), a.quiet) else 1
    return 0 if rows else 1


if __name__ == '__main__':
    sys.exit(main())
