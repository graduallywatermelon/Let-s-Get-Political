#!/usr/bin/env python3
"""what leads the wiretap.

  lead.py                                 the leads on the record, and what runs behind them
  lead.py --find g20 trade                story keys whose headlines mention those words
  lead.py --set 1 <story key> <note...>   put a story at the top, 2 sits under it
  lead.py --clear 1                       take one lead off
  lead.py --clear all                     let the outlets count order the whole feed again

the lead is written into wiretap_leads with your name and a note, so the front page of the floor is
a decision somebody signed rather than something a sort did by itself.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scrape_wiretap import ask_mysql, load_into_mysql, env_value

WHO = os.environ.get('USERNAME') or os.environ.get('USER') or 'desk'


def quote(text):
    return "'" + str(text).replace("\\", "\\\\").replace("'", "''") + "'"


def spread(key):
    """how many desks are standing on a story, and which ones"""
    rows = ask_mysql("select count(distinct source_key), group_concat(distinct substring_index(source_key,'-',1)"
                     " order by 1) from wiretap_items where story_key=%s" % quote(key), False)
    if not rows or not rows[0].strip():
        return 0, ''
    parts = rows[0].split('\t')
    return int(parts[0]), parts[1] if len(parts) > 1 else ''


def headline_of(key):
    rows = ask_mysql("select headline from wiretap_items where story_key=%s order by filed_dt desc, id desc limit 1"
                     % quote(key), False)
    return rows[0].strip() if rows else ''


def show():
    rows = ask_mysql("select rank_no, story_key, note, set_by, set_dt from wiretap_leads order by rank_no,"
                     " story_key", False)
    if not rows:
        print('   no leads set: the feed is ordered by how many outlets filed each event')
    for line in rows:
        bits = line.split('\t')
        if len(bits) < 5:
            continue
        outlets, desks = spread(bits[1])
        if not outlets:
            print('   %s. %s' % (bits[0], bits[1]))
            print('      dead lead: nothing on the wire carries that story key any more, the scraper has')
            print('      renamed the story. clear it, or --find the new key and set that one')
            continue
        print('   %s. %s' % (bits[0], headline_of(bits[1])))
        print('      %s   %d outlets: %s' % (bits[1], outlets, desks))
        print('      set by %s on %s%s' % (bits[3] or '?', bits[4], ('  "' + bits[2] + '"') if bits[2] else ''))
    return True


def find(terms):
    for term in terms:
        like = '%' + term.replace("'", "''") + '%'
        rows = ask_mysql("select story_key, count(distinct source_key) outlets, count(*) rows,"
                         " max(headline) from wiretap_items where headline like %s or standfirst like %s"
                         " group by story_key order by outlets desc, max(filed_dt) desc limit 10" % (quote(like),
                                                                                                      quote(like)),
                         False)
        print('\n   stories mentioning "%s":' % term)
        if not rows:
            print('      nothing on the wiretap')
        for line in rows:
            bits = line.split('\t')
            print('      %-26s %s outlet(s), %s rows   %s' % (bits[0], bits[1], bits[2], bits[3][:62]))
    print('\n   set one with:  lead.py --set 1 <story key> why you picked it')
    return True


def set_lead(rank, key, note):
    outlets, desks = spread(key)
    if not outlets:
        print('   no dispatch on the wiretap carries the story key %s' % key)
        print('   look them up with:  lead.py --find g20 trade')
        return False
    sql = ['set names utf8mb4;',
           'replace into wiretap_leads (story_key, rank_no, note, set_by) values (%s, %d, %s, %s);'
           % (quote(key), rank, quote(note), quote(WHO))]
    if not load_into_mysql('\n'.join(sql), True):
        return False
    print('   %d. %s' % (rank, headline_of(key)))
    print('      %d outlets: %s' % (outlets, desks))
    print('      lead %d set by %s%s' % (rank, WHO, ('  "' + note + '"') if note else ''))
    print('   the wiretap picks this up on the next reload')
    return True


def clear(which):
    if which == 'all':
        where = '1=1'
    elif which.isdigit():
        where = 'rank_no=' + which
    else:
        where = 'story_key=' + quote(which)
    if not load_into_mysql('set names utf8mb4; delete from wiretap_leads where ' + where + ';', True):
        return False
    print('   took the lead off (%s)' % which)
    return True


def main(argv):
    args = argv[1:]
    if not args or args[0] in ('--now', '-l'):
        return 0 if show() else 1
    if args[0] == '--find':
        return 0 if find(args[1:] or ['g20']) else 1
    if args[0] == '--set':
        if len(args) < 3 or not args[1].isdigit():
            print('   usage: lead.py --set 1 <story key> [why]')
            return 1
        return 0 if set_lead(int(args[1]), args[2], ' '.join(args[3:])) else 1
    if args[0] == '--clear':
        return 0 if clear(args[1] if len(args) > 1 else 'all') else 1
    print(__doc__)
    return 1


if __name__ == '__main__':
    sys.exit(main(sys.argv))
