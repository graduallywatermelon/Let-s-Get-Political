#!/usr/bin/env python3
"""Brings real dispatches into the wiretap from eighteen desks spread across the political spectrum.

    python scripts/scrape_wiretap.py                 fetch, show them, write server/seed/wiretap-live.json
    python scripts/scrape_wiretap.py --load          the same, then upsert them into mysql (lgp_web)
    python scripts/scrape_wiretap.py --only tribune --limit 5
    python scripts/scrape_wiretap.py --load --print-sql
    python scripts/scrape_wiretap.py --bodies 6      how many articles per desk to open for text
    python scripts/scrape_wiretap.py --no-bodies     feed text only, no article fetches
    python scripts/scrape_wiretap.py --wipe          drop the scraped rows again

Most desks come from rss. Reuters closed their own feeds, so that desk comes through Google News
and keeps the google link, with the label saying so. The Tribune blocks rss crawlers (403) so that
desk reads its chandigarh listing page instead. Times of India, India Today and the Journal give
headlines only (the pages are rendered by javascript or held behind a paywall), which is still worth
having: a headline places a paper on the spectrum and groups into a story even with no body.

Each desk carries a lean from -3 to +3. That rating is ours, written into wiretap_desks so the
colour on the page is a claim on the record and not a feeling in a stylesheet.

Dispatches are also filed under a story_key: the headline of one event matched across desks, so the
page can show "the quake that killed 39" next to "the quake that killed 14".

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
    # left
    {
        'key': 'jacobin', 'label': 'Jacobin', 'how': 'rss', 'lean': -3,
        'url': 'https://jacobin.com/feed',
        'place': 'New York', 'country': 'World', 'code': 'US',
        'note': 'US democratic socialist magazine',
    },
    {
        'key': 'commondreams', 'label': 'Common Dreams', 'how': 'rss', 'lean': -2,
        'url': 'https://www.commondreams.org/rss.xml',
        'place': 'Washington', 'country': 'World', 'code': 'US',
        'note': 'US left, progressive advocacy reporting',
    },
    {
        'key': 'guardian', 'label': 'The Guardian', 'how': 'rss', 'lean': -2,
        'url': 'https://www.theguardian.com/international/rss',
        'place': 'London', 'country': 'World', 'code': 'GB',
        'note': 'UK centre-left to left',
    },
    {
        'key': 'scroll', 'label': 'Scroll.in', 'how': 'rss', 'lean': -2,
        'url': 'https://feeds.feedburner.com/ScrollinArticles.rss',
        'place': 'Mumbai', 'country': 'India', 'code': 'IN',
        'note': 'Indian left, long-form accountability',
    },
    {
        'key': 'aljazeera', 'label': 'Al Jazeera', 'how': 'rss', 'lean': -1,
        'url': 'https://www.aljazeera.com/xml/rss/all.xml',
        'place': 'Doha', 'country': 'World', 'code': '',
        'note': 'Qatar-funded, global south framing',
    },
    {
        'key': 'nytimes', 'label': 'The New York Times', 'how': 'rss', 'lean': -1,
        'url': 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml',
        'place': 'New York', 'country': 'World', 'code': 'US',
        'note': 'US centre-left',
    },
    {
        'key': 'indianexpress', 'label': 'The Indian Express', 'how': 'rss', 'lean': -1,
        'url': 'https://indianexpress.com/feed/',
        'place': 'New Delhi', 'country': 'India', 'code': 'IN',
        'note': 'Indian centre, watchdog investigations',
    },
    # centre
    {
        'key': 'reuters', 'label': 'Reuters via Google News', 'how': 'rss', 'lean': 0,
        'url': 'https://news.google.com/rss/search?q=site:reuters.com&hl=en-US&gl=US&ceid=US:en',
        'place': 'London', 'country': 'World', 'code': '', 'strip': ' - Reuters',
        'note': 'wire service, fact-led copy',
    },
    {
        'key': 'bbc', 'label': 'BBC News', 'how': 'rss', 'lean': 0,
        'url': 'https://feeds.bbci.co.uk/news/world/rss.xml',
        'place': 'London', 'country': 'World', 'code': 'GB',
        'note': 'UK public broadcaster',
    },
    {
        'key': 'thehindu', 'label': 'The Hindu', 'how': 'rss', 'lean': 0,
        'url': 'https://www.thehindu.com/news/national/feeder/default.rss',
        'place': 'Chennai', 'country': 'India', 'code': 'IN',
        'note': 'Indian centre, broadsheet',
    },
    {
        'key': 'tribune', 'label': 'The Tribune, Chandigarh', 'how': 'html', 'lean': 0,
        'url': 'https://www.tribuneindia.com/news/chandigarh/',
        'place': 'Chandigarh', 'country': 'India \u00b7 Punjab', 'code': 'IN',
        'note': 'regional daily, Punjab and Chandigarh',
    },
    # right
    {
        'key': 'timesofindia', 'label': 'Times of India', 'how': 'rss', 'lean': 1,
        'url': 'https://timesofindia.indiatimes.com/rssfeedstopstories.cms',
        'place': 'New Delhi', 'country': 'India', 'code': 'IN',
        'note': 'Indian centre-right, the biggest English daily',
    },
    {
        'key': 'indiatoday', 'label': 'India Today', 'how': 'rss', 'lean': 1,
        'url': 'https://www.indiatoday.in/rss/1206578',
        'place': 'New Delhi', 'country': 'India', 'code': 'IN',
        'note': 'Indian centre-right television network',
    },
    {
        'key': 'wsj', 'label': 'The Wall Street Journal', 'how': 'rss', 'lean': 2,
        'url': 'https://feeds.a.dj.com/rss/RSSWorldNews.xml',
        'place': 'New York', 'country': 'World', 'code': 'US',
        'note': 'US business right on policy',
    },
    {
        'key': 'nytpost', 'label': 'New York Post', 'how': 'rss', 'lean': 2,
        'url': 'https://nypost.com/feed/',
        'place': 'New York', 'country': 'World', 'code': 'US',
        'note': 'US right tabloid',
    },
    {
        'key': 'fox', 'label': 'Fox News', 'how': 'rss', 'lean': 2,
        'url': 'https://moxie.foxnews.com/google-publisher/latest.xml',
        'place': 'New York', 'country': 'World', 'code': 'US',
        'note': 'US right',
    },
    {
        'key': 'natrev', 'label': 'National Review', 'how': 'rss', 'lean': 3,
        'url': 'https://www.nationalreview.com/feed/',
        'place': 'New York', 'country': 'World', 'code': 'US',
        'note': 'US right opinion',
    },
    {
        'key': 'opindia', 'label': 'OpIndia', 'how': 'rss', 'lean': 3,
        'url': 'https://www.opindia.com/feed/',
        'place': 'New Delhi', 'country': 'India', 'code': 'IN',
        'note': 'Indian Hindu-nationalist leaning outlet',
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
         'world cup', 'ranji', 'wbtc', 'wimbledon', 'grand slam',
         # added after a live run, when one entertainment item got through on none of the words above:
         # "NBC makes up for Goo Goo Dolls Thanksgiving backlash with cheeky SNF segment"
         'nfl', 'snf', 'nhl', 'mlb', 'pga', 'lpga', 'super bowl', 'touchdown', 'quarterback',
         'thanksgiving', 'gala', 'award show', 'late night', 'talk show', 'comedy', 'cartoon',
         'netflix', 'ott', 'disney', 'remake', 'spin-off', 'cameo')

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


STOP = ('the', 'and', 'for', 'with', 'from', 'that', 'this', 'than', 'after', 'over', 'into',
        'its', 'has', 'have', 'was', 'were', 'are', 'will', 'says', 'said', 'about', 'their',
        'they', 'what', 'when', 'where', 'while', 'amid', 'not', 'but', 'his', 'her', 'who',
        'how', 'why', 'new', 'year', 'years', 'says', 'week', 'day', 'tells', 'over')


COMMON = ('police', 'government', 'minister', 'ministers', 'court', 'courts', 'president', 'pm',
          'people', 'country', 'state', 'states', 'national', 'india', 'world', 'york', 'delhi',
          'says', 'say', 'tells', 'death', 'deaths', 'killed', 'attack', 'protest', 'party',
          'parties', 'election', 'news', 'story', 'video', 'photos', 'live', 'update', 'updates',
          'first', 'more', 'calls', 'call', 'warns', 'after', 'news', 'week', 'day', 'year')


def words(text):
    """the words that identify the event itself. no stopwords, no words every political desk uses
    (police, government, minister - two unrelated crackdowns would match on those), and no bare
    numbers: two desks reporting a toll differently is the entire point of grouping them"""
    flat = re.sub(r'\b\d[\d,.]*\b', ' ', (text or '').lower())
    return {w for w in re.findall(r"[a-z][a-z'-]{3,}", flat) if w not in STOP and w not in COMMON}


def same_story(mine, theirs):
    """containment, not jaccard: a scroll headline and a times headline for one event are different
    lengths on purpose ("over 160 indigo flights cancelled as microsoft outage disrupts air travel"
    and "indigo chaos deepens: 281 flights cancelled, delhi worst-hit" are the same collapse)"""
    if not mine or not theirs:
        return False
    shared = mine & theirs
    if len(shared) < 3:
        return False
    return len(shared) / float(min(len(mine), len(theirs))) >= 0.40


CREDIT = re.compile(r'(?i)(click for|read more|read also|sign up|subscribe|cookie|all rights|'
                    r'advertise|download (our|the) app|follow us|your email|privacy policy)')


def paragraphs(page):
    """the article's own paragraphs. crude and effective: a paragraph nobody wrote is shorter than
    sixty characters or asks you to subscribe"""
    body = re.sub(r'(?is)<(script|style|noscript|figure|figcaption|aside|form|footer|header|nav)[^>]*>.*?</\1>',
                  ' ', page or '')
    out, seen = [], set()
    for raw in re.findall(r'(?is)<p[^>]*>(.*?)</p>', body):
        t = clean(raw)
        if not 60 < len(t) < 700 or CREDIT.search(t) or t in seen:
            continue
        seen.add(t)
        out.append(t)
    return out


def full_paras(url):
    """opens the article for the summary the feed did not carry. a desk whose page is rendered by
    javascript or held behind a paywall answers with nothing, which is why three of them run on
    headlines alone"""
    try:
        return paragraphs(fetch(url))[:4]
    except Exception:
        return []


def desk_sql():
    """keeps wiretap_desks honest: the python list is the source of truth for feeds and lean, the
    table is what the api joins to colour a row"""
    out = ['set names utf8mb4;']
    for d in DESKS:
        out.append('insert into wiretap_desks(desk_key,label,lean,feed_url,note) values(%s,%s,%s,%s,%s)'
                   ' on duplicate key update label=values(label), lean=values(lean),'
                   ' feed_url=values(feed_url), note=values(note);'
                   % (quote(d['key']), quote(d['label']), quote(str(d.get('lean', 0))),
                      quote(d['url']), quote(d.get('note', ''))))
    return '\n'.join(out) + '\n'


def group_stories(rows, days=5):
    """files dispatches under one story per event. every headline of the week is compared with every
    other and the matches are merged transitively, because three desks will describe one collapsed
    airline network three different ways and matching each row against the first thing it resembles
    splits one event into three stories. the key is the lowest slug in the group, so the same set of
    dispatches always lands on the same key. a dispatch nobody else filed is its own story"""
    entries = []
    found = ask_mysql("select slug, headline from wiretap_items where origin='scraped'"
                      " and filed_dt > date_sub(now(), interval %d day)" % days, True)
    for line in found:
        parts = line.split('\t', 1)
        if len(parts) == 2:
            entries.append([parts[0], words(parts[1])])
    for r in rows:
        entries.append([r['id'], words(r['headline'])])
    keys = story_keys(entries)
    for r in rows:
        r['story'] = keys.get(r['id'], r['id'])
    return rows


def story_keys(entries):
    """union-find over [slug, words] pairs: two headlines about one event share a key, and because
    the merge is transitive a group of three desks that only overlap two at a time still ends up as
    one story. the key is the lowest slug, so the same dispatches always land on the same key"""
    parent = {}

    def find(key):
        parent.setdefault(key, key)
        while parent[key] != key:
            parent[key] = parent[parent[key]]
            key = parent[key]
        return key

    for i in range(len(entries)):
        find(entries[i][0])
        for j in range(i):
            if same_story(entries[i][1], entries[j][1]):
                a, b = find(entries[i][0]), find(entries[j][0])
                if a != b:
                    parent[max(a, b)] = min(a, b)
    return {slug: find(slug) for slug, _ in entries}


def regroup(quiet):
    """re-files every stored dispatch under the current matching rule, so the rule can be tuned
    without fetching the world again"""
    found = ask_mysql("select slug, headline, ifnull(story_key,'') from wiretap_items"
                      " where origin='scraped'", True)
    entries, current = [], {}
    for line in found:
        parts = line.split('\t', 2)
        if len(parts) != 3:
            continue
        entries.append([parts[0], words(parts[1])])
        current[parts[0]] = parts[2]
    keys = story_keys(entries)
    sql = ['set names utf8mb4;']
    moved = 0
    for slug_name, now in keys.items():
        if current.get(slug_name) != now:
            moved += 1
            sql.append('update wiretap_items set story_key=%s where slug=%s;'
                       % (quote(now), quote(slug_name)))
    if not moved:
        print('   every dispatch is already filed under the current rule')
        return True
    print('   %d dispatches re-filed' % moved)
    return load_into_mysql('\n'.join(sql) + '\n', quiet)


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
            'content': clean(it.findtext('{http://purl.org/rss/1.0/modules/content/}encoded')),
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
                    'content': '', 'url': url, 'filed': when(None)})
    return out


def is_noise(row):
    h = row['headline'].lower()
    if not NOISE_WORDS.search(h):
        return False
    return not CIVIC_WORDS.search(h)


def gather(desk, limit, keep_noise=False, bodies=3):
    try:
        body = fetch(desk['url'])
    except Exception as e:
        print('   ! %s: %s' % (desk['label'], e))
        return []
    raw = tribune_items(body, desk) if desk['how'] == 'html' else rss_items(body, desk)
    if not keep_noise:
        raw = [r for r in raw if not is_noise(r)]
    rows = []
    for index, r in enumerate(raw[:limit]):
        lead = tidy_lead(r['headline'], r['standfirst'], desk)
        text = paragraphs(r.get('content')) if len(r.get('content') or '') > 220 else []
        if not text and lead and index < bodies:
            text = full_paras(r['url'])
        if lead and text:
            text = [p for p in text if not p.startswith(lead[:40])]
        if not lead and text:
            lead = text[0]
            text = text[1:]
        rows.append({
            'id': slug(desk['key'], r['url']),
            'kind': classify(r['headline'] + ' ' + lead + ' ' + ' '.join(text[:1])),
            'country': desk['country'],
            'code': desk['code'],
            'place': desk['place'],
            'filed': r['filed'],
            'headline': r['headline'][:190],
            'standfirst': lead[:400],
            'body': [p[:700] for p in text[:4]] or ([lead[:900]] if lead else []),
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
                   + 'figures,sources,origin,source_key,story_key,filed_dt)'
                   + ' values(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)')
        keep = (' on duplicate key update headline=values(headline), standfirst=values(standfirst),'
                + ' body=values(body), filed_label=values(filed_label), filed_dt=values(filed_dt),'
                + ' kind=values(kind), story_key=values(story_key), fetched_dt=current_timestamp(3);')
        args = (quote(r['id']), quote(r['kind']), quote(r['country']), quote(r['code']), quote(r['place']),
                quote(r['filed']), quote(r['headline']), quote(r['standfirst']),
                quote(json.dumps(r['body'], ensure_ascii=False)), quote('[]'),
                quote(json.dumps(r['srcs'], ensure_ascii=False)), quote('scraped'), quote(r['sourceKey']),
                quote(r.get('story') or r['id']), quote(r['filed']))
        out.append((columns + keep) % args)
    return '\n'.join(out) + '\n'


def lean_tag(lean):
    """how a desk's lean reads on the console: L2 is two steps left, C is centre"""
    return 'C' if not lean else ('L%d' % -lean if lean < 0 else 'R%d' % lean)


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
    ap.add_argument('--limit', type=int, default=6, help='dispatches per desk (default 6)')
    ap.add_argument('--bodies', type=int, default=3,
                    help='how many articles per desk to open for a longer summary (default 3)')
    ap.add_argument('--no-bodies', action='store_true', help='feed text only, never open an article')
    ap.add_argument('--no-group', action='store_true',
                    help='do not file dispatches under a shared story_key')
    ap.add_argument('--regroup', action='store_true',
                    help='re-file the dispatches already stored under the current matching rule, and stop')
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

    if getattr(a, 'regroup', False):
        ok = regroup(a.quiet)
        print('stories regrouped' if ok else 'regroup failed')
        return 0 if ok else 1

    if a.purge_noise:
        ok = purge_noise(a.quiet)
        print('scraped dispatches purged' if ok else 'purge failed')
        return 0 if ok else 1

    wanted = [d for d in DESKS if not a.only or d['key'] in [w.strip().lower() for w in a.only.split(',')]]
    if not wanted:
        print('no desk by that name. known: ' + ', '.join(d['key'] for d in DESKS))
        return 1

    bodies = 0 if a.no_bodies else a.bodies
    rows = []
    per_desk = {}
    for desk in wanted:
        got = gather(desk, a.limit, a.keep_noise, bodies)
        per_desk[desk['key']] = got
        rows += got
        if not a.quiet:
            print('%-26s %+d %2d  %s' % (desk['label'], desk.get('lean', 0), len(got), desk['url'][:52]))
            for r in got[:2]:
                print('     [%-7s %s] %s' % (r['kind'], lean_tag(desk.get('lean', 0)), r['headline'][:66]))

    if rows and not a.no_group:
        group_stories(rows)
        grouped = {}
        for r in rows:
            grouped.setdefault(r['story'], []).append(r)
        pairs = [v for v in grouped.values() if len(v) > 1]
        if not a.quiet:
            print('\n%d of these %d dispatches share a story with another desk' % (
                sum(len(v) for v in pairs), len(rows)))

    payload = {'madeOn': datetime.now().astimezone().isoformat(timespec='seconds'), 'feed': rows}
    with open(a.out, 'w', encoding='utf-8') as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
        f.write('\n')
    if not a.quiet:
        print('\n%d dispatches -> %s' % (len(rows), a.out))

    if a.print_sql:
        print('\n' + desk_sql() + sql_for(rows))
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
        return 0 if load_into_mysql(desk_sql() + sql_for(rows), a.quiet) else 1
    return 0 if rows else 1


if __name__ == '__main__':
    sys.exit(main())
