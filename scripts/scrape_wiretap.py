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
          'sit-in', 'riot', 'crowd', 'farmers', 'students', 'unions', 'hartal', 'walkout')
BALLOT = ('election', 'electoral', 'vote', 'voter', 'ballot', 'candidate', 'poll', 'referendum',
          'mandate', 'campaign', 'party', 'parties', 'assembly seat', 'majority', 'exit poll',
          'convention', 'nomination', 'primary', 'seat share')
HOUSE = ('assembly', 'parliament', 'parliamentary', 'vidhan', 'lok sabha', 'rajya sabha', 'senate',
         'lawmaker', 'lawmakers', 'mla', 'mlas', 'mp', 'mps', 'committee', 'speaker', 'resolution',
         'resolutions', 'motion', 'no-confidence', 'ordinance', 'bipartisan')
# 'missile strikes' is a crisis and 'general strike' is a street, and both contain 'strike'. the
# violent reading is checked first, otherwise gaza files under protests
CONFLICT = ('airstrike', 'air strike', 'missile strike', 'drone strike', 'bombing', 'bomb attack',
            'shelling', 'shooting', 'massacre', 'killed', 'dead', 'died', 'deaths', 'casualties',
            'strike on', 'strikes on', 'strikes hit', 'fire on', 'offensive in')
COURT = ('court', 'judge', 'judiciary', 'verdict', 'hearing', 'bench', 'appeal', 'indicted',
         'charged', 'acquitted', 'convicted', 'lawsuit', 'injunction', 'arrest', 'arrested',
         'arraign', 'detained', 'investigation', 'probe', 'money laundering', 'corruption', 'cjbi')
CRISIS = ('killed', 'kills', 'died', 'death', 'deaths', 'blast', 'blasts', 'bomb', 'bombs', 'attack',
          'attacks', 'shooting', 'earthquake', 'flood', 'cyclone', 'landslide', 'crash', 'missile',
          'missiles', 'airstrike', 'massacre', 'hostage', 'injure', 'injured', 'wounded', 'casualties',
          'explosion', 'trapped', 'rape', 'raped', 'assault', 'molest')
# deliberately no 'minister': "tiger recaptured, forest minister says" is a tiger story
POLICY = ('budget', 'tariff', 'trade', 'bill', 'law', 'reform', 'tax', 'taxation', 'policy',
          'sanctions', 'government', 'govt', 'cabinet', 'regulation', 'spending', 'subsidy',
          'wages', 'pension', 'agreement', 'talks', 'summit', 'treaty', 'deal', 'immigration',
          'ceasefire', 'white paper', 'green paper')

# the feeds carry sport and film as well; this is a political wiretap, so those are dropped.
# whole words only, because 'actor' lives inside 'factory' and a factory bombing is not cinema
NOISE = ('vs', 'premier league', 'football', 'footballer', 'cricket', 'batsman', 'bowler', 'wicket',
         'tennis', 'nba', 'boxing', 'olympic', 'olympics', 'ipl', 'match win', 'match', 'goal',
         'goals', 'medal', 'medals', 'golf', 'championship', 'champion', 'tournament', 'stadium',
         'movie', 'movies', 'film review', 'film', 'box office', 'trailer', 'song', 'singer',
         'concert', 'album', 'bollywood', 'hollywood', 'actor', 'actors', 'actress', 'celebrity',
         'musical', 'premiere', 'red carpet', 'web series', 'horoscope', 'zodiac', 'recipe',
         'beauty', 'fashion week', 'game', 'games', 'series win', 'points table', 'basketball',
         'bundesliga', 'la liga', 'uefa', 'fifa', 'test match', 'hockey', 'skating', 'athletics',
         'world cup', 'ranji', 'wbtc', 'wimbledon', 'grand slam')

# a word list alone is still too blunt: "judge deals blow to trump's golf course project" carries a
# sport word and is a court ruling. anything on this list keeps its dispatch, noise word or not.
CIVIC = ('president', 'pm', 'prime minister', 'premier minister', 'minister', 'ministers',
         'ministry',
         'government', 'govt', 'parliament', 'parliamentary', 'assembly', 'vidhan', 'council',
         'councillor', 'court', 'courts', 'judiciary', 'judge', 'judges', 'ruling', 'rulings',
         'verdict', 'law', 'laws', 'legal', 'bill', 'bills', 'act', 'policy', 'policies',
         'reform', 'election', 'elections', 'vote', 'votes', 'voting', 'voter', 'voters',
         'ballot', 'ballots', 'poll', 'polls', 'referendum', 'party', 'parties', 'candidate',
         'candidates', 'campaign', 'majority', 'mandate', 'protest', 'protests', 'rally',
         'march', 'strike', 'strikes', 'hartal', 'bandh', 'union', 'unions', 'farmers',
         'student', 'students', 'police', 'arrest', 'arrested', 'detained', 'killed', 'died',
         'death', 'deaths', 'injure', 'injured', 'blast', 'blasts', 'bomb', 'bombs', 'attack',
         'attackers', 'war', 'wars', 'warfare', 'ceasefire', 'conflict', 'security', 'terror',
         'militant',
         'army', 'missile', 'nuclear', 'sanction', 'sanctions', 'treaty', 'treaties', 'deal',
         'deals', 'agreement', 'trade', 'tariff', 'tariffs', 'budget', 'tax', 'taxes', 'taxation',
         'spending', 'immigration', 'border', 'embassy', 'diplomat', 'diplomacy', 'un',
         'united nations', 'nato', 'senator', 'senators', 'congress', 'mp', 'mps', 'mla', 'mlas',
         'governor', 'mayor', 'municipal', 'ward', 'cabinet', 'opposition', 'coalition',
         'resigns', 'resignation', 'lawmaker', 'lawmakers')


def whole_words(words):
    """one regex for a word list. whole words, so 'actor' cannot match inside 'factory'; an optional
    s/es ending, so 'protest' still catches 'protests' and 'strike' catches 'strikes'"""
    return re.compile(r'\b(?:' + '|'.join(re.escape(w.strip()) for w in words) + r')(?:es|s)?\b')


NOISE_WORDS = whole_words(NOISE)
CIVIC_WORDS = whole_words(CIVIC)
STREET_WORDS = whole_words(STREET)
BALLOT_WORDS = whole_words(BALLOT)
HOUSE_WORDS = whole_words(HOUSE)
COURT_WORDS = whole_words(COURT)
CRISIS_WORDS = whole_words(CRISIS)
POLICY_WORDS = whole_words(POLICY)
CONFLICT_WORDS = whole_words(CONFLICT)


def classify(headline):
    """which desk a dispatch belongs on. order is the argument: a protest arrest is a street story
    before it is a court story, an election riot is a street story before it is a poll. nothing
    matched is not 'in the house', it is just the wire"""
    h = headline.lower()
    if CONFLICT_WORDS.search(h):
        return 'crisis'
    for words, desk in ((STREET_WORDS, 'street'), (BALLOT_WORDS, 'vote'), (HOUSE_WORDS, 'house'),
                        (COURT_WORDS, 'court'), (CRISIS_WORDS, 'crisis'), (POLICY_WORDS, 'policy')):
        if words.search(h):
            return desk
    return 'wire'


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


def tidy_lead(headline, description, desk):
    """a standfirst that repeats the headline is worse than no standfirst. google news hands back the
    title with the paper's name glued on the end ("... in Iran Reuters"), and plenty of feeds carry no
    description at all, so both cases come out of here empty and the page prints the headline alone"""
    t = (description or '').strip()
    for tail in (desk.get('strip'), desk['label'], desk['key']):
        if not tail:
            continue
        while t.endswith(tail) or t.endswith(' ' + tail):
            t = (t[:-len(tail)] if t.endswith(tail) else t[:-len(tail) - 1]).strip()
    flat = lambda s: re.sub(r'[\s.!?:;\u2013\u2014-]+$', '', s).lower().strip()
    if not t or flat(t) == flat(headline) or (len(flat(t)) < len(flat(headline)) + 14 and flat(t).startswith(flat(headline))):
        return ''
    return t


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
    h = row['headline'].lower()
    if not NOISE_WORDS.search(h):
        return False
    return not CIVIC_WORDS.search(h)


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
        lead = tidy_lead(r['headline'], r['standfirst'], desk)
        rows.append({
            'id': slug(desk['key'], r['url']),
            'kind': classify(r['headline'] + ' ' + lead),
            'country': desk['country'],
            'code': desk['code'],
            'place': desk['place'],
            'filed': r['filed'],
            'headline': r['headline'][:190],
            'standfirst': lead[:400],
            'body': [lead[:900]] if lead else [],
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


def ask_mysql(sql, quiet):
    """runs sql and hands back the rows, tab separated (mysql -N -B). '' when it failed"""
    mysql_bin = env_value('MYSQL_BIN', 'mysql')
    cmd = [mysql_bin, '-h', env_value('DB_HOST', 'localhost'), '-P', env_value('DB_PORT', '3306'),
           '-u', env_value('DB_USER', 'root'), '-D', env_value('DB_NAME', 'lgp_web'),
           '-N', '-B', '--default-character-set=utf8mb4']
    env = dict(os.environ)
    env['MYSQL_PWD'] = env_value('DB_PASS', '')
    run = subprocess.run(cmd, input=sql.encode('utf-8'), capture_output=True, env=env)
    if run.returncode != 0:
        print('mysql said: ' + run.stderr.decode('utf-8', 'replace').strip())
        return []
    return run.stdout.decode('utf-8', 'replace').splitlines()


def purge_noise(quiet):
    """deletes the scraped rows that the current noise filter would not have fetched, so a table
    filled before the filter widened does not keep showing a golf result on the front page"""
    found = ask_mysql("select slug, headline from wiretap_items where origin='scraped'", quiet)
    hits = [line.split('\t', 1) for line in found if line.strip()]
    hits = [r for r in hits if len(r) == 2 and is_noise({'headline': r[1]})]
    if not hits:
        print('   nothing to purge: no scraped dispatch reads as sport or film')
        return True
    sql = ['set names utf8mb4;']
    for slug_name, headline in hits:
        print('   drop  %s' % headline[:72])
        sql.append("delete c from comments c join wiretap_items w on w.id = c.target_id"
                   " where c.target_type='WIRETAP' and w.slug=%s;" % quote(slug_name))
        sql.append("delete from wiretap_items where slug=%s;" % quote(slug_name))
    return load_into_mysql('\n'.join(sql) + '\n', quiet)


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
    ap.add_argument('--keep-noise', action='store_true',
                    help='keep the sport and film items too (a civic word in the headline keeps it anyway)')
    ap.add_argument('--purge-noise', action='store_true',
                    help='delete the scraped rows already stored that the noise filter would not fetch, and stop')
    ap.add_argument('--prune', action='store_true',
                    help='also delete scraped rows of the fetched desks that this run did not find again')
    ap.add_argument('--quiet', action='store_true')
    a = ap.parse_args()

    if a.wipe:
        ok = wipe(a.quiet)
        print('scraped dispatches removed' if ok else 'wipe failed')
        return 0 if ok else 1

    if a.purge_noise:
        ok = purge_noise(a.quiet)
        print('scraped dispatches purged' if ok else 'purge failed')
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
