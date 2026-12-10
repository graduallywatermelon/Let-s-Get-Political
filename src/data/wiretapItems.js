// The Wiretap — filed dispatches, the live floor, and the sitting diary.
// Everything here is dated, sourced and re-openable. Demo copy as of Tue 27–Wed 28 Oct 2026.

// Six desks and a catch-all. A tiger recaptured and a factory blast were both being filed "in the
// house", which is a claim about a legislature that neither of them makes.
export const KIND_LABEL = {
  vote: 'At the polls',
  street: 'On the streets',
  house: 'In the house',
  court: 'In court',
  policy: 'Policy & trade',
  crisis: 'Crisis desk',
  wire: 'From the wire',
};

export const FEED_FILTERS = [
  ['all', 'Everything filed'],
  ['vote', 'At the polls'],
  ['street', 'On the streets'],
  ['house', 'In the house'],
  ['court', 'In court'],
  ['policy', 'Policy & trade'],
  ['crisis', 'Crisis desk'],
  ['wire', 'From the wire'],
  ['home', 'Your own floor'],
];

// The row used to lead with the city the desk sits in — "Doha", "London" — which told a reader
// nothing about who filed the dispatch. These are the names on the paper, keyed on the desk half of
// source_key. Everything without a desk is written content, and this site's own wire is LSGP Wire.
export const DESK_LABEL = {
  aljazeera: 'Al Jazeera',
  reuters: 'Reuters',
  nytimes: 'The New York Times',
  tribune: 'Chandigarh Tribune',
};

export function deskOf(d) {
  if (d && d.deskLabel) return d.deskLabel;
  const key = String((d && d.source) || '').split('-')[0];
  return DESK_LABEL[key] || 'LSGP Wire';
}

// Where a desk sits is a rating stored in wiretap_desks (lean, -3 to +3) and shown as a colour, so
// it can be argued about at a viva instead of being buried in a class name. Blue is left, red is
// right, grey is centre: the same ramp Ground News uses, applied to our own judgement of 18 desks.
export function leanOf(d, fallback = 0) {
  const n = Number(d && d.lean);
  return Number.isFinite(n) ? Math.max(-3, Math.min(3, n)) : fallback;
}

export function leanClass(lean) {
  const n = Math.max(-3, Math.min(3, Number(lean) || 0));
  if (n === 0) return 'lean-c';
  return n < 0 ? 'lean-l' + -n : 'lean-r' + n;
}

export function leanName(lean) {
  const n = Math.max(-3, Math.min(3, Number(lean) || 0));
  if (n === 0) return 'Centre';
  if (n === -1) return 'Centre-left';
  if (n === 1) return 'Centre-right';
  return n < 0 ? 'Left' : 'Right';
}

// Two headlines of one event that report different figures — the whole reason to put the desks side
// by side. Headlines only, because a summary is full of numbers that are not in dispute (a clock
// time, a year, a district number), and clocks are how this check first lied: "ours 39, theirs 5/13"
// was 5:13am.
export function figuresDiffer(mine, theirs) {
  const nums = (t) => String(t || '')
    .replace(/\d{1,2}:\d{2}\s*(am|pm)?/gi, ' ')
    .replace(/\b(19|20)\d{2}\b/g, ' ')
    .match(/\d[\d,]*/g) || [];
  const a = [...new Set(nums(mine).map((n) => n.replace(/,+$/, '')))];
  const b = [...new Set(nums(theirs).map((n) => n.replace(/,+$/, '')))];
  if (!a.length || !b.length || b.some((n) => a.includes(n))) return null;
  return { ours: a.slice(0, 2), theirs: b.slice(0, 2) };
}

export function kindLabel(d) {
  return KIND_LABEL[d && d.kind] || KIND_LABEL.wire;
}

export const wiretapFeed = [
  {
    id: 'mansa-body',
    kind: 'street',
    country: 'India · Punjab',
    code: 'IN',
    place: 'Mansa',
    filed: '2026-10-27T21:15:00+05:30',
    headline: 'The coffin, the road, and three names in a case file',
    standfirst:
      'A family sat with their son’s body on the Sirsa–Mansa road and asked for an FIR. Police took the body away, and took Lakha Sidhana, Bhana Sidhu and Mohanjit Sheron with it.',
    body: [
      'Daljit Singh, 35, of Bhamme Kalan, was believed to have died of a drug overdose on 26 October. His family refused cremation, blocked the Sirsa–Mansa road and demanded a case against the dealers he had named. On Tuesday the police removed the coffin from the protest; a video shows a man held by his hair as the body is carried off, and the body was later moved under guard to AIIMS Bathinda. Three police personnel were injured in the scuffle that followed, and three protesters have been booked.',
      'Among those detained were the protest leaders Lakha Sidhana, Bhana Sidhu and Mohanjit Sheron. The police line is that the cause of death is still under investigation and that they are “appealing” to the family to consent to a post-mortem. Bikram Singh Majithia of the Shiromani Akali Dal posted the footage with the line that snatching a body and driving off was “a grave insult to the deceased”, and recalled 1984. It is the second time in a fortnight that Mansa has closed its roads over a death: Parvinder Singh Jhota was shot dead on 13 October.',
    ],
    figures: [
      ['27 Oct', 'coffin taken from the road'],
      ['3', 'protest leaders detained'],
      ['AIIMS', 'Bathinda, under guard'],
    ],
    srcs: [
      { label: 'ThePrint / PTI — police take the body away', url: 'https://theprint.in/india/opposition-slams-punjab-police-for-taking-mans-body-away-as-family-sits-in-protest/3083322/' },
      { label: 'Babushahi — Sidhana, Sidhu and Sheron detained', url: 'https://www.babushahi.com/view-news.php?id=228914' },
      { label: 'NDTV — “Police snatched the body”', url: 'https://www.ndtv.com/india-news/police-snatched-body-opposition-targets-bhagwant-mann-over-drug-death-in-punjab-12244801' },
      { label: 'NewsDrum — the coffin and the drag on the Mansa road', url: 'https://www.newsdrum.in/national/punjab-police-snatch-daljit-singhs-coffin-drag-sikh-man-by-hair-on-mansa-road-12759177' },
    ],
  },
  {
    id: 'israel-knesset',
    kind: 'vote',
    country: 'Israel',
    code: 'IL',
    place: 'Jerusalem',
    filed: '2026-10-28T01:40:00+03:00',
    headline: 'Israel votes, and the exit polls hand it to nobody',
    standfirst:
      'Turnout of 77.7%, the highest since 1999, and three broadcasters agreeing on a split: 50 for Netanyahu, 53 for Eisenkot’s camp, 17 who will not join either.',
    body: [
      'The exit polls published at 22:00 by Kan 11, Channel 13 and N12 gave the outgoing Netanyahu bloc 50 seats and the opposition camp gathered around Gadi Eisenkot’s Yashar and Naftali Bennett’s Together 52–53, with Arab-led lists on 17–18 and no party on its own above 25. Sixty-one of 120 is a majority; on these numbers the prime minister’s camp is one or two seats short of blocking it, and the kingmaker seats belong to people who have ruled out serving under him. Likud led the first sliver of the real count — 26.44% of the valid votes in the CEC’s first 128 polling stations — against 18.80% for Yashar.',
      'This is the first election held since 7 October 2023 and since the February war with Iran, and Netanyahu’s political survival, not his policy record, was the question on the ballot. The double envelopes of soldiers, hospital patients, diplomats and prisoners are counted over the following days and have moved single mandates before; the Central Elections Committee publishes its final result within eight days. Until then, every seat number on this page is a projection with a source, not an outcome.',
    ],
    figures: [
      ['50 / 53', 'Netanyahu bloc vs opposition, exit polls'],
      ['77.7%', 'turnout, highest since 1999'],
      ['61', 'seats needed of 120'],
    ],
    srcs: [
      { label: 'Reuters — exit polls show deadlock', url: 'https://www.reuters.com/world/middle-east/netanyahus-political-survival-line-israel-votes-2026-10-27/' },
      { label: 'Al Jazeera — no clear winner', url: 'https://www.aljazeera.com/news/2026-10-27/exit-polls-following-israeli-elections-indicate-no-clear-winner' },
      { label: 'Votendi — exit polls and the first CEC files', url: 'https://votendi.com/israel-election-2026-live-results-knesset-seats/' },
      { label: 'CNBC — war, security and the coalition maths', url: 'https://www.cnbc.com/2026-10-26/israel-election-netanyahu-iran-gaza-palestine.html' },
    ],
  },
  {
    id: 'brazil-runoff',
    kind: 'vote',
    country: 'Brazil',
    code: 'BR',
    place: 'Brasília',
    filed: '2026-10-26T06:30:00+02:00',
    headline: 'Lula turns a first-round defeat into a fourth term',
    standfirst:
      'Flávio Bolsonaro won the opening round and lost the runoff. The TSE closed the count at 23:26 Brasília time and the concession never arrived.',
    body: [
      'With every polling section processed, the Superior Electoral Court put Luiz Inácio Lula da Silva on 64,256,232 votes — 51.79% of the valid ballots — against 59,826,041 (48.21%) for Flávio Bolsonaro. It is the first time since Brazil returned to direct elections in 1989 that a president has won the runoff after losing the first round: on 4 October Bolsonaro led 47.03% to 45.16%.',
      'Datafolha called the race at 20:46 Brasília time, while the official feed was still tabulating. Bolsonaro declined to concede that night and left his camp to argue, without evidence, about the electronic ballot. Lula inherits a National Congress rebuilt in the same week, a president-elect in Washington watching the Amazon, and a mandate of 3.6 million votes in the most polarised count since 2018.',
    ],
    figures: [
      ['51.79%', 'Lula, share of valid votes'],
      ['48.21%', 'Flávio Bolsonaro'],
      ['100%', 'TSE polling sections processed'],
    ],
    srcs: [
      { label: 'The Guardian — second round results', url: 'https://www.theguardian.com/world/ng-interactive/2026/oct/25/brazil-election-2026-live-second-round-results' },
      { label: 'CNBC — Lula wins fourth term', url: 'https://www.cnbc.com/2026-10-26/brazil-lula-win-presidential-election-runoff-vote.html' },
      { label: 'TSE count, preserved by Votendi', url: 'https://votendi.com/brazil-runoff-2026-live-results/' },
      { label: 'Wikipedia — 2026 Brazilian general election', url: 'https://en.wikipedia.org/wiki/2026_Brazilian_general_election' },
    ],
  },
  {
    id: 'serbia-assembly',
    kind: 'vote',
    country: 'Serbia',
    code: 'RS',
    place: 'Belgrade',
    filed: '2026-10-25T22:10:00+02:00',
    headline: 'Twelve years of Vučić end with a students’ majority',
    standfirst:
      'A protest list that existed on paper a year ago took 53% of the vote and a projected 141 of 250 seats. The man who called the election conceded before dawn.',
    body: [
      'With 96.9% of polling stations reported, the Republic Electoral Commission put "Student List — Students Win" on 53% and the SNS-led "Aleksandar Vučić — United Serbia" on 38.8%. The final CeSID–Ipsos projection seats them 141 to 103, with no other list clearing the threshold apart from national-minority parties. Turnout reached 68.87% — roughly ten points above 2023 and the highest in decades.',
      'The vote was snap-called on 9 September, an attempt to break an exhausted street movement that began after the Novi Sad railway canopy collapse of November 2024. It instead handed that movement the government. Vučić conceded on election night; the EU’s first message to the incoming cabinet was that the door is open.',
    ],
    figures: [
      ['53%', 'Student List, valid votes'],
      ['141', 'projected seats of 250'],
      ['68.87%', 'turnout'],
    ],
    srcs: [
      { label: 'Reuters — Vučić concedes defeat', url: 'https://www.reuters.com/world/europe/serbia-votes-students-seek-unseat-vucic-snap-election-2026-10-25/' },
      { label: 'Politico — a landslide for the students', url: 'https://www.politico.eu/article/serbia-aleksandar-vucic-concedes-defeat-after-tense-parliamentary-elections/' },
      { label: 'Wikipedia — 2026 Serbian parliamentary election', url: 'https://en.wikipedia.org/wiki/2026_Serbian_parliamentary_election' },
    ],
  },
  {
    id: 'france-strike',
    kind: 'street',
    country: 'France',
    code: 'FR',
    place: 'Paris',
    filed: '2026-10-26T09:05:00+01:00',
    headline: 'What began as lycée pickets is now a strike calendar',
    standfirst:
      'Five union confederations have set 5 November as a national stop. The Yellow Vests have taken 31 October, and the interior ministry is counting for a winter of them.',
    body: [
      'The Interior Ministry counted 410,000 marchers on 24 October, with 70,000 police and gendarmes deployed to prevent a repeat of the 17 October looting; 1,314 arrests were reported after that day. What started in September as high-school protests over school conditions and the cost of living has been joined by SUD Éducation, fire crews, farmers and now the confederations: CFDT, CGT, Force Ouvrière, UNSA and FSU published their national call on 5 October against a 2027 budget that freezes benefits through inflation.',
      'Solidaires’ co-leader Murielle Guilbert called it "an aggregation of anger" and asked people back into the streets on 31 October. The SNCF walkout notice is filed for 5 November. Macron has promised order and dismissed foreign comment on the unrest as "stupid"; the government has offered education concessions that the student unions have refused as too late.',
    ],
    figures: [
      ['410,000', 'marchers, 24 Oct (Interior)'],
      ['5 Nov', 'national strike, 5 unions'],
      ['1,314', 'arrests after 17 Oct'],
    ],
    srcs: [
      { label: 'RFI — unions and protest groups call fresh rallies', url: 'https://www.rfi.fr/en/france/20261026-french-unions-and-protest-groups-call-fresh-rallies-and-nationwide-strike' },
      { label: 'Reuters — the government faces a fresh test', url: 'https://www.reuters.com/world/europe/french-government-faces-fresh-test-yellow-vests-mobilise-2026-10-21/' },
      { label: 'Reuters — students vow more protests', url: 'https://www.reuters.com/world/europe/french-minister-says-halloween-protests-could-turn-violent-2026-10-26/' },
      { label: 'Wikipedia — 2026 French student protests', url: 'https://en.wikipedia.org/wiki/2026_French_student_protests' },
    ],
  },
  {
    id: 'punjab-da-strike',
    kind: 'street',
    country: 'India · Punjab',
    code: 'IN',
    place: 'Chandigarh',
    filed: '2026-10-27T19:05:00+05:30',
    headline: 'The bench loses patience, and the street escalates with it',
    standfirst:
      'A ₹1 lakh cost on the Chief Secretary, an order to appear in person, and a two-day hartal that emptied the Secretariat. The demand is one line long: pay the DA the court has already ordered paid.',
    body: [
      'On 3 August the Punjab and Haryana High Court directed the state to clear the pending DA dues of government employees and pensioners; the government has signalled it will carry the order to the Supreme Court. In the meantime more than 150 employee organisations backed the 27 August "Maha Hartal" — claimed at over 3 lakh employees and 3.5 lakh pensioners — and followed it with a two-day statewide stop on 21–22 October that hit bus services, treasuries and district offices.',
      'The unions declare 2026 a "year of protest" and count 3.5 lakh serving staff against IAS and IPS scales that moved regularly. On 26–27 October the confrontation moved from the office to the bench and back: in a contempt petition filed by retired Chief Engineer Nirmal Singh and the unions, Justice Harsh Bunger imposed a cost of ₹1 lakh on Chief Secretary K.A.P. Sinha, ordered an affidavit by 30 October and summoned him to appear in person on 3 November, noting that the state’s Supreme Court petition had sat on the registry’s defect list for weeks. The dues in dispute cover 1 January 2016 to 30 June 2021 and about 8 lakh employees and pensioners.',
    ],
    figures: [
      ['₹1 lakh', 'cost on the Chief Secretary'],
      ['3 Nov', 'he must appear in person'],
      ['30 Oct', 'affidavit with a payment timeline'],
    ],
    srcs: [
      { label: 'PTC News — Chief Secretary fined over DA arrears', url: 'https://www.ptcnews.tv/punjab/punjab-da-arrears-high-court-fines-chief-secretary-rs-1-lakh-4431015' },
      { label: 'North Desk — the contempt hearing, in detail', url: 'https://northdesk.in/punjab-da-case-hc-slaps-1-lakh-cost-on-chief/' },
      { label: 'The Statesman — Rs 1 lakh cost, November 3 hearing', url: 'https://www.thestatesman.com/india/punjab-da-arrears-case-high-court-fines-chief-secretary-rs-1-lakh-1503655690.html' },
      { label: 'True Scoop — the DA row, explained', url: 'https://www.truescoopnews.com/punjab/punjab-govt-vs-employees-da-dispute-explained-what-has-happened-so-far-what-next' },
      { label: 'Rozana Spokesman — “year of protest”', url: 'https://www.rozanaspokesman.com/news/punjab/140126/punjab-govt-staff-declare-2026-year-of-protest-over-pending-da-dues.html' },
      { label: 'Sach Kahoon — two-day strike, in Punjabi', url: 'https://sachkahoonpunjabi.com/state/punjab/punjab-government-employees-protest/article-60878' },
    ],
  },
  {
    id: 'punjab-jhota',
    kind: 'street',
    country: 'India · Punjab',
    code: 'IN',
    place: 'Mansa',
    filed: '2026-10-15T14:20:00+05:30',
    headline: 'A bandh called by a father, answered by a state',
    standfirst:
      'Parvinder Singh Jhota was killed on 13 October for naming the dealers in his district. Two days later the shops from Mansa to Mohali did not open.',
    body: [
      'The bandh began at 6 am, called by Jhota’s father Bhim Singh; markets, bakeries and private schools stayed down across several districts, roads were blocked, and the family refused cremation until action followed. Farmer unions, traders’ bodies, the Congress, the Shiromani Akali Dal and the BJP marched on the same demand, which is what made it unmanageable for the government.',
      'The killing set the tone of the assembly session that opened on 22 October: the House was adjourned within minutes on day one, order was restored on day two with a floral tribute and a statement from the Speaker, and the drug trade stayed the headline of a six-day session the opposition had already booked a grievance for.',
    ],
    figures: [
      ['13 Oct', 'Jhota killed in Mansa'],
      ['15 Oct', 'statewide bandh'],
      ['6 days', 'of assembly that followed'],
    ],
    srcs: [
      { label: 'Tehelka — markets shut, family refuses cremation', url: 'https://tehelka.com/punjab-bandh-over-jhota-killing-markets-shut-farmers-protest-family-refuses-cremation.html' },
      { label: 'The Reporting Times — battle lines for a six-day session', url: 'https://www.thereportingtimes.com/legislative-battle-lines-drawn-for-six-day-punjab-assembly-session/' },
    ],
  },
  {
    id: 'punjab-resolutions',
    kind: 'house',
    country: 'India · Punjab',
    code: 'IN',
    place: 'Chandigarh',
    filed: '2026-10-27T16:55:00+05:30',
    headline: 'Eight resolutions, one voice, and a message to New Delhi',
    standfirst:
      'On the last day of its 13th session the Vidhan Sabha agreed with itself eight times: on the Yamuna, the headworks, the Dam Safety Act, and the corridor to Kartarpur.',
    body: [
      'The House passed resolutions seeking Punjab’s "legitimate and equitable share" in Yamuna waters; control of the Ropar, Harike and Ferozepur headworks; rejection of the Dam Safety Act, 2021; payment of royalty for Sutlej, Ravi and Beas water sent to Rajasthan; execution of the Ujh project with diversion to Ranjit Sagar; continuation of the state’s welfare schemes; the reopening of the Sri Kartarpur Sahib Corridor; and authority for the Speaker to nominate two members to the Senate of Panjab University.',
      'Finance Minister Harpal Singh Cheema moved the welfare resolution, Education Minister Harjot Singh Bains moved Kartarpur, and Water Resources Minister Barinder Kumar Goyal moved the river cluster — with the Chief Minister telling the House that Punjab "would no longer tolerate" being short-changed on its waters.',
    ],
    figures: [
      ['8', 'resolutions, all unanimous'],
      ['27 Oct', 'final sitting of the 13th session'],
      ['2', 'Panjab University Senate seats'],
    ],
    srcs: [
      { label: 'Punjab Newsline — eight resolutions on the final day', url: 'https://www.punjabnewsline.com/news/punjab-assembly-unanimously-passes-eight-resolutions-on-final-day-of-session' },
      { label: 'Indian Express — the call on Kartarpur', url: 'https://indianexpress.com/article/cities/chandigarh/punjab-assembly-kartarpur-corridor-reopening-demand-10939209/' },
    ],
  },
];

export const wiretapTicker = [
  'JERUSALEM · exit polls at 22:00 give Netanyahu 50, Eisenkot’s camp 53, Arab lists 17 — 61 governs',
  'MANSA · police take Daljit Singh’s coffin from the road; Sidhana, Sidhu and Sheron detained',
  'BRASÍLIA · Lula declared winner of the runoff at 51.79% — concession still with Bolsonaro',
  'BELGRADE · Student List projected at 141 of 250 seats; turnout 68.87%',
  'PARIS · CFDT, CGT, FO, UNSA and FSU set a national stop for 5 November',
  'CHANDIGARH · Punjab Vidhan Sabha passes eight resolutions on the last day',
  'MANSA · employee unions hold the second day of the DA hartal',
  'NEW YORK · Security Council renews the 1591 Sudan sanctions panel to 11 December (res. 2830)',
];

// The live floor. Two feeds of the same sitting, plus the standing channels.
export const wiretapStreams = [
  {
    id: 'pvs-official-2710',
    feed: 'Punjab Vidhan Sabha · official',
    videoId: 'nG4F7p80WW0',
    title: '[Live] 13th session of the 16th Punjab Vidhan Sabha — 27 October, day six',
    note: 'The assembly’s own camera and the NeVA feed. Sitting called to order at 11:00 IST by Speaker Kulthar Singh Sandhuwan.',
    url: 'https://www.youtube.com/watch?v=nG4F7p80WW0',
    standing: 'archived',
  },
  {
    id: 'tribune-2710',
    feed: 'The Tribune · commentary',
    videoId: 'OsL7b66Xg30',
    title: 'LIVE: 13th Session of the 16th Punjab Vidhan Sabha — 27 October',
    note: 'Same floor, second camera, with commentary over the question hour and the resolution cluster.',
    url: 'https://www.youtube.com/watch?v=OsL7b66Xg30',
    standing: 'archived',
  },
  {
    id: 'pvs-official-2310',
    feed: 'Punjab Vidhan Sabha · official',
    videoId: '8AOIq2CcDEs',
    title: '[Live] 13th session of the 16th Punjab Vidhan Sabha — 23 October',
    note: 'Day two: the House was adjourned twice over the Jhota killing before the tribute was read.',
    url: 'https://www.youtube.com/watch?v=8AOIq2CcDEs',
    standing: 'archived',
  },
  {
    id: 'pvs-official-2210',
    feed: 'Punjab Vidhan Sabha · official',
    videoId: '6GR87zfUVGI',
    title: '[Live] 13th session of the 16th Punjab Vidhan Sabha — 22 October',
    note: 'Day one: nine minutes of sitting, then adjournment.',
    url: 'https://www.youtube.com/watch?v=6GR87zfUVGI',
    standing: 'archived',
  },
];

// Day-by-day diary of the sitting the video is showing.
export const sittings = [
  ['Thu 22', 'Question hour never reached — the House adjourned after nine minutes over the Jhota killing.'],
  ['Fri 23', 'Ruckus again; a floral tribute to Parvinder Singh Jhota is read and the drug debate is scheduled.'],
  ['Sat 24', 'Zero Hour: narcotics, law and order, and the allegations of graft the opposition filed in advance.'],
  ['Mon 26', 'Resolutions moved — waters, headworks, the Dam Safety Act, and a resolution on the Election Commissioner.'],
  ['Tue 27', 'Eight resolutions adopted unanimously; Kartarpur and the welfare cluster close the session.'],
];

// Which floor belongs to the reader. Matched on the clock, not on an IP lookup.
const INDIA_FLOOR = {
    country: 'India',
    floor: 'Punjab Vidhan Sabha',
    place: 'Chandigarh',
    channel: '@PunjabVidhanSabha',
    channelUrl: 'https://www.youtube.com/@PunjabVidhanSabha/streams',
    portal: 'NeVA — live session index',
    portalUrl: 'https://pvs.neva.gov.in/',
  };

// Browsers report either spelling of the same zone; older ones report Calcutta.
export const FLOORS = {
  'Asia/Kolkata': INDIA_FLOOR,
  'Asia/Calcutta': INDIA_FLOOR,
  'Asia/Amritsar': INDIA_FLOOR,
  'Asia/New_Delhi': INDIA_FLOOR,
};

export const DEFAULT_FLOOR = {
  country: 'not matched to a floor',
  floor: 'Punjab Vidhan Sabha',
  place: 'Chandigarh',
  channel: '@PunjabVidhanSabha',
  channelUrl: 'https://www.youtube.com/@PunjabVidhanSabha/streams',
  portal: 'NeVA — live session index',
  portalUrl: 'https://pvs.neva.gov.in/',
};
