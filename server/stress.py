#!/usr/bin/env python3
"""
Concurrency check for the JSON floor: does the connection pool hold, and does "one citizen, one vote"
survive twenty seats clicking aye in the same millisecond?

    python server/stress.py                  # against 127.0.0.1:8080
    API=http://127.0.0.1:8080/api SEATS=40 python server/stress.py

Reads the bill id from the api, so it needs at least one open division on the board
(server/sql/V2__open_a_few_divisions.sql, or a citizen bill).
"""
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

API = os.environ.get("API", "http://127.0.0.1:8080/api")
SEATS = int(os.environ.get("SEATS", "20"))
READS = int(os.environ.get("READS", "60"))


def call(method, path, body=None, token=None, timeout=15):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(API + path, data=data, method=method)
    req.add_header("content-type", "application/json")
    if token:
        req.add_header("authorization", "Bearer " + token)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            raw = r.read().decode()
            return r.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        raw = e.read().decode()
        try:
            return e.code, json.loads(raw)
        except ValueError:
            return e.code, {"raw": raw[:120]}
    except Exception as e:  # noqa: BLE001
        return 0, {"error": str(e)[:120]}


RUN = int(time.time())


def seat(i):
    """one citizen, one account: every simulated citizen registers, then votes with its own token"""
    code, body = call("POST", "/accounts",
                      {"username": "smoke-str-%d-%d" % (RUN, i), "pass": "stresspass42"})
    if code != 200:
        raise SystemExit("could not register a citizen: %s %s" % (code, body))
    return body["token"]


def main():
    print("api   : %s" % API)
    code, health = call("GET", "/health")
    if code != 200:
        raise SystemExit("api is not answering (%s)" % code)
    print("health: mysql %s, %s bills, pool %s" % (health["mysql"], health["bills"], health["pool"]))

    print("\n1. registering %d citizens at once" % SEATS)
    t0 = time.time()
    with ThreadPoolExecutor(max_workers=SEATS) as pool:
        tokens = list(pool.map(seat, range(SEATS)))
    took = time.time() - t0
    print("   %d seats in %.2fs (%.0f/s)" % (len(tokens), took, len(tokens) / took))

    code, bills = call("GET", "/bills")
    open_bills = [b for b in bills if b["status"] == "live"]
    if not open_bills:
        print("\nno open division - apply server/sql/V2 and try again")
        return
    bill = open_bills[0]
    bid = bill["id"]
    print("\n2. %d citizens vote aye on bill %s (%s) at the same time" % (SEATS, bid, bill["ref"]))

    before = call("GET", "/bills/%s/tally" % bid)[1]["ayes"]
    t0 = time.time()
    with ThreadPoolExecutor(max_workers=SEATS) as pool:
        results = list(
            pool.map(lambda t: call("POST", "/bills/%s/vote" % bid, {"side": "aye"}, t), tokens)
        )
    took = time.time() - t0
    ok = sum(1 for c, _ in results if c == 200)
    codes = {}
    for c, _ in results:
        codes[c] = codes.get(c, 0) + 1
    after = call("GET", "/bills/%s/tally" % bid)[1]["ayes"]
    print("   %d/%d accepted in %.2fs, http codes %s" % (ok, SEATS, took, codes))
    print("   ayes %d -> %d (delta %d, seats %d)" % (before, after, after - before, SEATS))
    same = after - before == SEATS
    print("   %s one row per citizen (no lost or double-counted vote)" % ("ok  " if same else "FAIL"))

    print("\n3. %d parallel reads while the write set settles" % READS)
    paths = ["/bills", "/bills/1", "/bills/1/clauses", "/ledger", "/comments?ref=bill:1", "/bills/1/tally"]
    t0 = time.time()
    with ThreadPoolExecutor(max_workers=16) as pool:
        reads = list(pool.map(lambda i: call("GET", paths[i % len(paths)]), range(READS)))
    took = time.time() - t0
    good = sum(1 for c, _ in reads if c == 200)
    print("   %d/%d ok in %.2fs (%.0f req/s)" % (good, len(reads), took, len(reads) / took))
    if good != len(reads):
        for c, b in reads:
            if c != 200:
                print("   FAIL %s %s" % (c, str(b)[:160]))
                break

    print("\n4. a slow-ish query does not starve the floor")
    t0 = time.time()
    with ThreadPoolExecutor(max_workers=16) as pool:
        # the needle needs quoting: raw spaces are not a legal url, and 0 here was my bug, not the api's
        futs = [
            pool.submit(call, "GET", "/bills?q=" + urllib.parse.quote("water charge %d" % i)) for i in range(40)
        ]
        got = [f.result() for f in futs]
    slow = time.time() - t0
    ok2 = sum(1 for c, _ in got if c == 200)
    code, h2 = call("GET", "/health")
    print("   40 searches in %.2fs (%d ok), pool now %s" % (slow, ok2, h2.get("pool")))
    print("\n%s" % ("PASS" if same and good == len(reads) and ok2 == 40 else "READ THE FAILS ABOVE"))


if __name__ == "__main__":
    main()
