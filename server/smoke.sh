#!/usr/bin/env bash
# walks one citizen's journey through the web floor and checks what mysql says afterwards
#   MSYS_NO_PATHCONV=1 bash smoke.sh
# needs the api running: java -cp "out;lib/*" lgp.api.ApiMain

B=${B:-http://127.0.0.1:8080/api}
PASS=0
FAIL=0
M=$(date +%s)

json() { python -c "import json,sys
d=json.load(sys.stdin)
print(eval(sys.argv[1]))" "$1" 2>/dev/null; }

check() { # check <name> <expected> <actual>
  if [ "$2" == "$3" ]; then
    PASS=$((PASS + 1)); printf "  \033[32mok\033[0m   %s\n" "$1"
  else
    FAIL=$((FAIL + 1)); printf "  \033[31mFAIL\033[0m %s\n        wanted %s, got %s\n" "$1" "$2" "$3"
  fi
}

code() { curl -s -o /dev/null -w "%{http_code}" "$@"; }

note() { printf "\n\033[1m%s\033[0m\n" "$1"; }

note "the floor is up"
check "health answers" "200" "$(code $B/health)"
SEED_BILLS=$(curl -s $B/bills | json "len([b for b in d if b['seed']])")
check "six bills seeded from the site copy" "6" "$SEED_BILLS"
check "the index lists the routes" "200" "$(code $B/)"

note "reading the chamber"
check "the chamber lists every bill" "6" "$(curl -s $B/bills | json "len([b for b in d if b['seed']])")"
check "one card is the ocean treaty" "True" "$(curl -s $B/bills | json "d[0]['name'].startswith('Ocean Treaty')")"
check "filter to the un" "2" "$(curl -s "$B/bills?org=un" | json "len(d)")"
check "search finds the algorithm bill" "True" "$(curl -s "$B/bills?q=algorithm" | json "d[0]['name'].startswith('Digital Rights')")"
check "counts ride on the row" "True" "$(curl -s $B/bills | json "isinstance(d[0]['comments'], int)")"
check "a bill carries its clauses" "4" "$(curl -s $B/bills/1 | json "len(d['clauses'])")"
check "clause labels come from the doc" "Article 1" "$(curl -s $B/bills/1 | json "d['clauses'][0]['n']")"
check "and its three bullets" "3" "$(curl -s $B/bills/1 | json "len(d['bullets'])")"
check "unknown bill is a 404" "404" "$(code $B/bills/999)"
check "words where a number goes" "400" "$(code $B/bills/not-a-number)"

note "an account"
WHO="smoke-$M"
TOKEN=$(curl -s -X POST $B/accounts -H 'content-type: application/json' -d "{\"username\":\"$WHO\",\"pass\":\"floorpass42\",\"name\":\"Smoke Clerk\"}" | json "d['token']")
check "a token is 40 characters" "40" "$(printf %s "$TOKEN" | wc -c | tr -d ' ')"
check "the token knows who it is" "$WHO" "$(curl -s $B/session -H "Authorization: Bearer $TOKEN" | json "d['username']")"
check "nobody signed in without one" "False" "$(curl -s $B/session | json "d['signedIn']")"
check "the name cannot be registered twice" "409" "$(code -X POST $B/accounts -H 'content-type: application/json' -d "{\"username\":\"$WHO\",\"pass\":\"floorpass42\"}")"
check "the wrong password is refused" "401" "$(code -X POST $B/session -H 'content-type: application/json' -d "{\"username\":\"$WHO\",\"pass\":\"floorpass43\"}")"
check "an unknown name fails identically" "401" "$(code -X POST $B/session -H 'content-type: application/json' -d '{"username":"nosuchcitizen","pass":"floorpass42"}')"
check "a password needs eight characters" "400" "$(code -X POST $B/accounts -H 'content-type: application/json' -d "{\"username\":\"smoke-$M-b\",\"pass\":\"ab1\"}")"
check "and both letters and numbers" "400" "$(code -X POST $B/accounts -H 'content-type: application/json' -d "{\"username\":\"smoke-$M-c\",\"pass\":\"onlyletters\"}")"
check "signing in again works" "200" "$(code -X POST $B/session -H 'content-type: application/json' -d "{\"username\":\"$WHO\",\"pass\":\"floorpass42\"}")"
check "and no seat is handed out quietly" "401" "$(code -X POST $B/session -H 'content-type: application/json' -d '{}')"

note "voting"
AYES=$(curl -s $B/bills/1/tally | json "d['ayes']")
check "no vote recorded for this seat" "None" "$(curl -s $B/bills/1/tally -H "Authorization: Bearer $TOKEN" | json "d['mine']")"
curl -s -X POST $B/bills/1/vote -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' -d '{"side":"aye"}' > /dev/null
check "the aye counted" "$((AYES + 1))" "$(curl -s $B/bills/1/tally -H "Authorization: Bearer $TOKEN" | json "d['ayes']")"
check "and is mine" "aye" "$(curl -s $B/bills/1/tally -H "Authorization: Bearer $TOKEN" | json "d['mine']")"
curl -s -X POST $B/bills/1/vote -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' -d '{"side":"nay"}' > /dev/null
check "changing it moves one vote, not two" "$AYES" "$(curl -s $B/bills/1/tally -H "Authorization: Bearer $TOKEN" | json "d['ayes']")"
check "nay now" "nay" "$(curl -s $B/bills/1/tally -H "Authorization: Bearer $TOKEN" | json "d['mine']")"
curl -s -X DELETE $B/bills/1/vote -H "Authorization: Bearer $TOKEN" -o /dev/null
check "taking it back leaves no trace" "None" "$(curl -s $B/bills/1/tally -H "Authorization: Bearer $TOKEN" | json "d['mine']")"
check "and the tally is back" "$AYES" "$(curl -s $B/bills/1/tally | json "d['ayes']")"
check "voting needs a seat" "401" "$(code -X POST $B/bills/1/vote -H 'content-type: application/json' -d '{"side":"aye"}')"
check "nonsense side is refused" "400" "$(code -X POST $B/bills/1/vote -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' -d '{"side":"maybe"}')"

note "a division that closed"
CLOSED=$(curl -s -X POST $B/bills -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"title":"Test Closing Order Bill","desc":"A short bill used to prove the clock works on the web floor.","body":"Every clause here exists to be closed. It says very little on purpose and the body is long enough to pass its own bar.","openMinutes":0}' | json "d['id']")
check "a bill tabled with no time left" "200" "$(code $B/bills/$CLOSED)"
check "it reads as closed" "closed" "$(curl -s $B/bills/$CLOSED | json "d['status']")"
check "and refuses a vote" "409" "$(code -X POST $B/bills/$CLOSED/vote -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' -d '{"side":"aye"}')"

note "the debate"
BEFORE=$(curl -s "$B/comments?ref=bill:1" | json "len(d)")
curl -s -X POST $B/comments -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"ref":"bill:1","text":"Checked against the filing, not the press release.","standing":"Observer"}' > /dev/null
check "one more on the thread" "$((BEFORE + 1))" "$(curl -s "$B/comments?ref=bill:1" | json "len(d)")"
check "mine is flagged for this seat" "True" "$(curl -s "$B/comments?ref=bill:1" -H "Authorization: Bearer $TOKEN" | json "d[-1]['mine']")"
check "seed comments are not mine" "False" "$(curl -s "$B/comments?ref=bill:1" -H "Authorization: Bearer $TOKEN" | json "d[0]['mine']")"
check "a long comment is refused" "400" "$(code -X POST $B/comments -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' -d "{\"ref\":\"bill:1\",\"text\":\"$(printf 'x%.0s' {1..700})\"}")"
check "a ref to nothing is a 404" "404" "$(code -X POST $B/comments -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' -d '{"ref":"bill:999","text":"Shouting into the gallery."}')"
check "talking needs a seat" "401" "$(code -X POST $B/comments -H 'content-type: application/json' -d '{"ref":"bill:1","text":"Anonymous noise."}')"

note "amendments"
AM=$(curl -s -X POST $B/bills/1/amendments -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"clauseNo":1,"wording":"Delete beyond national jurisdiction and insert under a joint trustee.","rationale":"Trusteeship is the older, weaker claim."}' | json "d['id']")
check "filed" "200" "$(test -n "$AM" && echo 200 || echo 0)"
SUPPORT=$(curl -s $B/bills/1/amendments -H "Authorization: Bearer $TOKEN" | json "d[-1]['supports']")
curl -s -X POST $B/amendments/$AM/second -H "Authorization: Bearer $TOKEN" > /dev/null
check "my second counts" "$((SUPPORT + 1))" "$(curl -s $B/bills/1/amendments -H "Authorization: Bearer $TOKEN" | json "d[-1]['supports']")"
check "seconded by me" "True" "$(curl -s $B/bills/1/amendments -H "Authorization: Bearer $TOKEN" | json "d[-1]['secondedByMe']")"
curl -s -X DELETE $B/amendments/$AM/second -H "Authorization: Bearer $TOKEN" > /dev/null
check "and withdraws" "$SUPPORT" "$(curl -s $B/bills/1/amendments -H "Authorization: Bearer $TOKEN" | json "d[-1]['supports']")"
check "vague wording is refused" "400" "$(code -X POST $B/bills/1/amendments -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' -d '{"clauseNo":1,"wording":"fix it"}')"
check "a clause that is not there" "400" "$(code -X POST $B/bills/1/amendments -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' -d '{"clauseNo":99,"wording":"Delete the words and insert other words."}')"

note "the ledger"
check "four seeded pairs" "4" "$(curl -s $B/ledger | json "len([r for r in d if r['seed']])")"
check "ids are the L- refs" "L-01" "$(curl -s $B/ledger | json "d[0]['id']")"
check "each side keeps its sources" "2" "$(curl -s $B/ledger/L-01 | json "len(d['then']['srcs'])")"
check "the reversal tag survived" "Reversal" "$(curl -s $B/ledger/L-01 | json "d['now']['tag']")"
CHECKS=$(curl -s $B/ledger/L-01 | json "d['checks']")
curl -s -X POST $B/ledger/L-01/verify -H "Authorization: Bearer $TOKEN" > /dev/null
check "my re-check counted" "$((CHECKS + 1))" "$(curl -s $B/ledger/L-01 -H "Authorization: Bearer $TOKEN" | json "d['checks']")"
check "verified by me" "True" "$(curl -s $B/ledger/L-01 -H "Authorization: Bearer $TOKEN" | json "d['verifiedByMe']")"
curl -s -X DELETE $B/ledger/L-01/verify -H "Authorization: Bearer $TOKEN" > /dev/null
check "and taken back" "$CHECKS" "$(curl -s $B/ledger/L-01 | json "d['checks']")"
check "verify needs a seat" "401" "$(code -X POST $B/ledger/L-01/verify)"
NEW=$(curl -s -X POST $B/ledger -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"person":"Test Minister","role":"Ministry of Small Things","org":"uk","thenQuote":"We will never charge for this service.","nowQuote":"A modest contribution towards the service.","context":"The promise was made in opposition and the charge arrived in the first budget after it, which is the reversal being recorded here.","thenLabel":"Hansard","thenUrl":"https://example.org/a"}' | json "d['id']")
check "a filed pair gets an L- ref" "True" "$(case $NEW in L-*) echo True ;; *) echo False ;; esac)"
check "with its sources attached" "1" "$(curl -s $B/ledger/$NEW | json "len(d['then']['srcs'])")"
check "thin context is refused" "400" "$(code -X POST $B/ledger -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' -d '{"person":"Test Minister","thenQuote":"A quote long enough to count.","nowQuote":"Another quote long enough.","context":"too short"}')"

note "the wiretap"
check "written dispatches listed" "8" "$(curl -s "$B/wiretap?origin=web" | json "len(d['items'])")"
check "a scraped desk answers too" "200" "$(code "$B/wiretap?origin=scraped")"
check "the front of the wire is not one desk" "True" "$(curl -s "$B/wiretap?origin=scraped&size=40" | json "len({i['source'].split('-')[0] for i in d['items'][:8]}) >= 3")"
check "no desk takes more than 3 of the first 8" "True" "$(curl -s "$B/wiretap?origin=scraped&size=40" | json "max([sum(1 for i in d['items'][:8] if i['source'].startswith(p)) for p in {i['source'].split('-')[0] for i in d['items'][:8]}]) <= 3")"
check "every dispatch names its paper and where that paper sits" "True" "$(curl -s "$B/wiretap?origin=scraped&size=80" | json "all(-3 <= i['lean'] <= 3 and i.get('deskLabel') for i in d['items'])")"
check "at least eight desks file on the wire" "True" "$(curl -s "$B/wiretap?origin=scraped&size=80" | json "len({i['deskLabel'] for i in d['items']}) >= 8")"
check "and the desks span both sides of the spectrum" "True" "$(curl -s "$B/wiretap?origin=scraped&size=80" | json "any(i['lean'] < 0 for i in d['items']) and any(i['lean'] > 0 for i in d['items'])")"
STORY=$(curl -s "$B/wiretap?origin=scraped&size=80" | json "([i['story'] for i in d['items'] if i.get('peers',1) > 1] or ['none'])[0]")
check "one event filed by two desks answers with both" "True" "$(curl -s "$B/wiretap/story/${STORY//\"/}" | json "len(d['items']) >= 2")"
check "read left to right" "True" "$(curl -s "$B/wiretap/story/${STORY//\"/}" | json "[i['lean'] for i in d['items']] == sorted(i['lean'] for i in d['items'])")"
check "a story nobody filed is 404" "404" "$(code "$B/wiretap/story/no-such-story")"
check "a desk counts its own rows" "True" "$(curl -s "$B/wiretap?origin=web&size=500" | json "d['total'] == len(d['items'])")"
TOTALS=$(curl -s "$B/wiretap?size=500" | json "d['total']")
SPLIT=$(( $(curl -s "$B/wiretap?origin=scraped&size=500" | json "d['total']") + $(curl -s "$B/wiretap?origin=web&size=500" | json "d['total']") ))
check "and the desks add up to the whole wire" "$TOTALS" "$SPLIT"
check "one dispatch" "200" "$(code $B/wiretap/mansa-body)"
check "its body came back as paragraphs" "2" "$(curl -s $B/wiretap/mansa-body | json "len(d['body'])")"
check "the sitting diary is there" "5" "$(curl -s $B/wiretap | json "len(d['sittings'])")"
check "and the ticker" "8" "$(curl -s $B/wiretap | json "len(d['ticker'])")"
check "unknown slug is a 404" "404" "$(code $B/wiretap/no-such-dispatch)"

note "flags and the paper"
check "a flag is filed" "200" "$(code -X POST $B/reports -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' -d '{"kind":"bill","refId":"1","reason":"Wrong source"}')"
check "and listed back" "True" "$(curl -s "$B/reports?kind=bill&refId=1" | json "len([r for r in d if r['reason']=='Wrong source']) >= 1")"
check "a flag needs a target" "400" "$(code -X POST $B/reports -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' -d '{"reason":"nothing pointed at"}')"
check "subscribe" "200" "$(code -X POST $B/subscriptions -H 'content-type: application/json' -d "{\"email\":\"smoke+$M@example.org\"}")"
check "twice is a conflict" "409" "$(code -X POST $B/subscriptions -H 'content-type: application/json' -d "{\"email\":\"smoke+$M@example.org\"}")"
check "a bad address is refused" "400" "$(code -X POST $B/subscriptions -H 'content-type: application/json' -d '{"email":"not-an-address"}')"

note "signing out"
check "the token is given back" "200" "$(code -X DELETE $B/session -H "Authorization: Bearer $TOKEN")"
check "and is dead on arrival afterwards" "401" "$(code -X POST $B/bills/1/vote -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' -d '{"side":"aye"}')"

printf "\n\033[1m%d passed, %d failed\033[0m  (%s)\n" "$PASS" "$FAIL" "$B"
[ "$FAIL" == "0" ]
