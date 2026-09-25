package lgp.logic;

import java.io.File;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.*;
import java.util.stream.*;
import lgp.db.*;
import lgp.io.SessionLog;
import lgp.logic.LgpExceptions.*;
import lgp.model.*;
import lgp.ui.Cli;

public class LgpCore {

	public static final int MAX_COMMENT = 600;
	public static final int MIN_CONTEXT = 80;
	public static final int MIN_QUOTE = 15;
	public static final int SECONDERS_NEEDED = 3;
	public static final int MIN_OPEN_MINUTES = 20;
	public static final int MAX_OPEN_MINUTES = 2880;
	public static final int SOON_SECONDS = 2700;
	public static final String[] DRAFT_WORDS = { "delete", "insert", "substitute", "amend", "renumber",
			"leave out", "omit", "add after" };

	private static final String[] STANDINGS = { "Delegate for Portugal", "Delegate for Kerala",
			"Delegate for Saxony", "Delegate for Ontario", "Retired bus mechanic", "Night-shift nurse",
			"Small shop owner", "Law student, 2nd year", "Councillor (independent)", "Concerned parent",
			"Ex-civil servant", "Farmer, 3rd generation" };

	private static final String[] VOICES = { "Ana R.", "Tomas B.", "Ifeoma K.", "Devendra S.", "Lena M.",
			"Yusuf A.", "Marta P.", "Kwame N.", "Sofia D.", "Jonas V.", "Nadia H.", "Peter O." };

	private static final String[] SHOTS = {
			"Reading the clause instead of the headline changes everything. Clause wording is the whole fight.",
			"Seconding nothing until someone tells me who pays for this.",
			"The deadline is the tell. Nobody tables a 3 week deadline expecting real scrutiny.",
			"I worked in a forecourt. The practical problem is wiring cost, not the target number.",
			"Compare this with what the same body said last spring before deciding what to believe.",
			"If enforcement is left to member states this will be a strongly worded letter.",
			"Fine in principle. Show me the complaints route for an ordinary household.",
			"Amend the penalty clause first, everything else is decoration.",
			"Co-signed. Not because it is perfect but because silence is also a vote.",
			"We should be arguing about the definitions, that is where the drift hides." };

	private Random rnd = new Random();
	public int maxList = 12;
	public List<Thread> workers = new ArrayList<Thread>();
	public long startedAt = System.currentTimeMillis();
	private int pulseCount = 0;

	public static String now() {
		return LocalDateTime.now().format(DateTimeFormatter.ofPattern("dd-MM HH:mm:ss"));
	}

	public List<Bill> allBills() {
		return BillStore.all();
	}

	public List<String> issuerChoices() {
		TreeSet<String> sortedSet = new TreeSet<String>();
		for (Bill b : BillStore.all()) {
			sortedSet.add(b.issuer);
		}
		return new ArrayList<String>(sortedSet);
	}

	public <T extends Searchable> List<T> grep(List<? extends T> items, String needle) {
		List<T> out = new ArrayList<T>();
		if (needle == null || needle.isBlank()) {
			for (T t : items) {
				out.add(t);
			}
			return out;
		}
		String n = needle.trim();
		Iterator<? extends T> it = items.iterator();
		while (it.hasNext()) {
			T t = it.next();
			if (t.matches(n)) {
				out.add(t);
			}
		}
		return out;
	}

	public List<Bill> searchBills(String issuer, String needle, String mode) {
		Stream<Bill> s = BillStore.all().stream();
		if (issuer != null && !issuer.equals("ALL")) {
			s = s.filter(b -> b.issuer.equalsIgnoreCase(issuer));
		}
		if ("open".equals(mode)) {
			s = s.filter(b -> b.statusOpen());
		} else if ("soon".equals(mode)) {
			s = s.filter(b -> b.statusOpen() && b.secondsLeft() < SOON_SECONDS);
		} else if ("citizen".equals(mode)) {
			s = s.filter(b -> b.citizenBill());
		}
		if (needle != null && !needle.isBlank()) {
			s = s.filter(b -> b.matches(needle));
		}
		List<Bill> out = s.sorted(Comparator.comparingLong(b -> b.closesAt)).limit(maxList)
				.collect(Collectors.toList());
		return out;
	}

	public static class Tally {
		public int ayes;
		public int nays;
		public double ayePct;

		public int total() {
			return ayes + nays;
		}

		public String line() {
			if (total() == 0) {
				return "no votes cast yet";
			}
			long a = Math.round(ayePct);
			return "AYE " + ayes + " (" + a + "%)  " + "NAY " + nays + " (" + (100 - a) + "%)";
		}
	}

	public Tally tally(long billId) {
		List<Vote> vs = DivisionStore.votesFor(billId);
		Map<String, Long> m = vs.stream().collect(Collectors.groupingBy(v -> v.choice, Collectors.counting()));
		Tally t = new Tally();
		t.ayes = m.getOrDefault("AYE", 0L).intValue();
		t.nays = m.getOrDefault("NAY", 0L).intValue();
		if (t.total() == 0) {
			return t;
		}
		t.ayePct = t.ayes * 100.0 / t.total();
		return t;
	}

	public void vote(Bill b, lgp.model.User u, String choice) {
		if (!b.statusOpen()) {
			throw new DivisionClosedException("The division on " + b.ref + " is " + b.status
					+ ". You cannot vote or change a vote on a division that has closed.");
		}
		if (b.closesAt > 0 && b.secondsLeft() <= 0) {
			closeDueDivisions();
			throw new DivisionClosedException("That division closed while you were deciding. Check the board.");
		}
		if (!choice.equalsIgnoreCase("AYE") && !choice.equalsIgnoreCase("NAY")) {
			throw new ValidationException("the only choices on a division are Aye and Nay");
		}
		DivisionStore.castVote(b.id, u.id, choice.toUpperCase(), now());
	}

	public long speak(Debatable d, lgp.model.User u, String standing, String body) {
		if (body == null || body.isBlank()) {
			throw new ValidationException("An empty speech is not entering the debate.");
		}
		if (body.length() > MAX_COMMENT) {
			throw new ValidationException("Too long (" + body.length() + "/" + MAX_COMMENT
					+ " characters). The floor is not a diary, shorten it.");
		}
		String st = (standing == null || standing.isBlank()) ? "A citizen" : Cli.cut(standing, 48);
		return DivisionStore.addComment(d.debatableKind(), d.debatableId(), u.id, u.displayName, st, body.trim(),
				now());
	}

	public List<Comment> debateOf(Debatable d) {
		return DivisionStore.comments(d.debatableKind(), d.debatableId());
	}

	public long proposeAmendment(Bill b, lgp.model.User u, int clauseNo, String wording, String rationale) {
		if (!b.statusOpen()) {
			throw new DivisionClosedException("No amendments on " + b.ref + ", the bill is " + b.status + ".");
		}
		if (clauseNo > b.clauseCount()) {
			throw new ValidationException("There is no clause " + clauseNo + ". This bill has " + b.clauseCount()
					+ " clause(s). Use 0 to hit the whole bill.");
		}
		String w = wording == null ? "" : wording.trim();
		String low = w.toLowerCase();
		boolean drafting = false;
		for (String word : DRAFT_WORDS) {
			if (low.contains(word)) {
				drafting = true;
			}
		}
		if (!drafting) {
			throw new ValidationException(
					"That reads like an opinion, not an amendment. Use drafting words: Delete / Insert / Substitute / Amend / Renumber."
							+ System.lineSeparator()
							+ "      Try: Delete \"at least two\" and substitute \"at least four\".");
		}
		if (w.length() < 20) {
			throw new ValidationException("Wording is too short to be operative (" + w.length() + "/20 minimum).");
		}
		if (rationale == null || rationale.trim().length() < 25) {
			throw new ValidationException("Give a rationale of at least 25 characters or nobody will second it.");
		}
		long id = DivisionStore.addAmendment(b.id, clauseNo, w, rationale.trim(), u.id, u.displayName, now());
		return id;
	}

	public int secondAmendment(Amendment a, lgp.model.User u) {
		if (a.proposerId == u.id) {
			throw new NotAllowedException("You cannot second your own amendment, that is the whole point of a second.");
		}
		if (DivisionStore.hasSeconded(a.id, u.id)) {
			throw new NotAllowedException("You already seconded amendment #" + a.id);
		}
		return DivisionStore.second(a.id, u.id);
	}

	public int unsecondAmendment(Amendment a, lgp.model.User u) {
		if (!DivisionStore.hasSeconded(a.id, u.id)) {
			throw new NotAllowedException("You never seconded amendment #" + a.id + " so there is nothing to withdraw");
		}
		return DivisionStore.unsecond(a.id, u.id);
	}

	public static List<Clause> splitClauses(String raw) {
		List<Clause> out = new ArrayList<Clause>();
		if (raw == null) {
			return out;
		}
		String t = raw.replace("\r", " ").trim();
		t = t.replaceAll("(?i)\\bclause\\s*\\d+\\s*[:\\-]?\\s*", " \n");
		String[] parts = t.split("\\n\\s*\\n|(?<=[a-zA-Z0-9\\.])\\s+\\n\\s*");
		int n = 1;
		for (String p : parts) {
			String piece = p.trim();
			if (piece.length() < 4) {
				continue;
			}
			String heading;
			if (piece.contains(" - ") && piece.indexOf(" - ") < 46) {
				heading = piece.substring(0, piece.indexOf(" - ")).trim();
				piece = piece.substring(piece.indexOf(" - ") + 3).trim();
			} else {
				heading = autoHeading(piece);
			}
			out.add(new Clause(n++, Cli.cut(heading, 60), piece));
		}
		return out;
	}

	private static String autoHeading(String text) {
		String[] w = text.split("\\s+");
		StringBuilder sb = new StringBuilder();
		for (int i = 0; i < w.length && i < 6; i++) {
			if (i > 0) {
				sb.append(' ');
			}
			sb.append(w[i]);
		}
		String h = sb.toString().replaceAll("[\\.,;:]$", "");
		if (h.isEmpty()) {
			return "Untitled clause";
		}
		return Character.toUpperCase(h.charAt(0)) + h.substring(1);
	}

	private boolean refTaken(String ref) {
		if (ref.startsWith("CB")) {
			return BillStore.byRef(ref) != null;
		}
		return Db.one("select id from ledger where ref=?", rs -> rs.getLong("id"), ref) != null;
	}

	public synchronized String nextRef(String prefix) {
		int year = LocalDate.now().getYear();
		String base = prefix + "-" + year + "-";
		int next = 1;
		while (refTaken(base + String.format("%04d", next))) {
			next++;
		}
		return base + String.format("%04d", next);
	}

	public static String humanOpen(int minutes) {
		if (minutes >= 1440 && minutes % 1440 == 0) {
			return (minutes / 1440) + (minutes / 1440 == 1 ? " day" : " days");
		}
		if (minutes >= 60) {
			int h = minutes / 60;
			int m = minutes % 60;
			return m == 0 ? h + (h == 1 ? " hour" : " hours") : h + "h " + m + "m";
		}
		return minutes + (minutes == 1 ? " minute" : " minutes");
	}

	public static int parseOpen(String s, int def) {
		String t = s == null ? "" : s.trim().toLowerCase().replace(" ", "");
		if (t.isEmpty()) {
			return def;
		}
		try {
			if (t.endsWith("d")) {
				return (int) Math.round(Double.parseDouble(t.substring(0, t.length() - 1)) * 1440);
			}
			if (t.endsWith("h")) {
				return (int) Math.round(Double.parseDouble(t.substring(0, t.length() - 1)) * 60);
			}
			return Integer.parseInt(t);
		} catch (NumberFormatException e) {
			return -1;
		}
	}

	public Bill tableBill(lgp.model.User u, String title, String summary, String operative, int minutesOpen) {
		if (title == null || title.trim().length() < 6) {
			throw new ValidationException("Give the bill a real name (6 characters minimum).");
		}
		if (summary == null || summary.trim().length() < 40) {
			throw new ValidationException("The plain language summary has to be at least 40 characters, "
					+ summary.trim().length() + " is not enough for a reader to decide anything.");
		}
		List<Clause> clauses = splitClauses(operative);
		if (clauses.isEmpty()) {
			throw new ValidationException("That operative text has no clauses in it. Separate them with a blank line.");
		}
		if (minutesOpen < MIN_OPEN_MINUTES || minutesOpen > MAX_OPEN_MINUTES) {
			throw new ValidationException("A division stays open between " + humanOpen(MIN_OPEN_MINUTES)
					+ " and " + humanOpen(MAX_OPEN_MINUTES) + ", " + humanOpen(minutesOpen) + " is not allowed.");
		}
		Bill b = new Bill();
		b.ref = nextRef("CB");
		b.title = title.trim();
		b.issuer = "Citizen drafts";
		b.stage = "Open for co-signature";
		b.sponsor = u.displayName + " (citizen, drafted on the Bench)";
		b.deadline = "opens now, closes in " + humanOpen(minutesOpen);
		b.summary = summary.trim();
		b.original = operative.trim();
		b.status = "OPEN";
		b.tabledAt = now();
		b.closesAt = System.currentTimeMillis() + minutesOpen * 60000L;
		b.cosignatures = 1;
		b.origin = "citizen";
		b.clauses = clauses;
		b.id = BillStore.insert(b);
		DivisionStore.addComment("BILL", b.id, u.id, u.displayName, u.nameForDebate(),
				"Tabled this bill on the Draft Bench. " + clauses.size() + " clause(s), reading as drafted.", now());
		return b;
	}

	public LocalDate parseDate(String s) {
		String t = s.trim();
		DateTimeFormatter[] fmts = { DateTimeFormatter.ofPattern("yyyy-MM-dd"),
				DateTimeFormatter.ofPattern("d MMM yyyy"), DateTimeFormatter.ofPattern("dd/MM/yyyy"),
				DateTimeFormatter.ofPattern("d-MMM-yy") };
		for (DateTimeFormatter f : fmts) {
			try {
				return LocalDate.parse(t, f);
			} catch (DateTimeParseException e) {
				continue;
			}
		}
		throw new ValidationException("Cannot read the date '" + s + "'. Use 2024-03-11 or 11 Mar 2024.");
	}

	private void checkQuote(String label, String quote) {
		if (quote == null || quote.trim().length() < MIN_QUOTE) {
			throw new ValidationException(
					label + " quote is missing or too short (" + MIN_QUOTE + " characters minimum).");
		}
	}

	private void checkSource(String label, String url) {
		if (url == null || url.isBlank()) {
			throw new ValidationException(label + " source link is required.");
		}
		String u = url.trim();
		if (!u.toLowerCase().startsWith("https://")) {
			throw new ValidationException(label + " source must be a working https:// link, got: " + u);
		}
		if (u.contains(" ") || !u.contains(".")) {
			throw new ValidationException(label + " source does not look like a link: " + u);
		}
	}

	public LedgerEntry proposeLedger(lgp.model.User u, LedgerEntry e) {
		checkQuote("Then", e.thenQuote);
		checkQuote("Now", e.nowQuote);
		if (e.person == null || e.person.trim().length() < 3) {
			throw new ValidationException("Name the person. Anonymous flip-flops cannot be checked.");
		}
		if (e.office == null || e.office.trim().length() < 3) {
			throw new ValidationException("Say which office or role they held when they said it.");
		}
		LocalDate then = parseDate(e.thenDate);
		LocalDate now2 = parseDate(e.nowDate);
		if (!now2.isAfter(then)) {
			throw new ValidationException(
					"The 'now' statement (" + now2 + ") has to come after the 'then' statement (" + then
							+ "). Otherwise it is not a flip, it is just a quote.");
		}
		checkSource("Then", e.srcThen);
		checkSource("Now", e.srcNow);
		if (e.srcThen.trim().equalsIgnoreCase(e.srcNow.trim())) {
			throw new ValidationException("Both quotes cannot be cited to the same single link, that is one source not two.");
		}
		if (e.context == null || e.context.trim().length() < MIN_CONTEXT) {
			throw new ValidationException("Write the context between the two statements, minimum " + MIN_CONTEXT
					+ " characters (you wrote " + (e.context == null ? 0 : e.context.trim().length()) + ").");
		}
		e.ref = nextRef("FL");
		e.status = "awaiting review";
		e.rechecks = 0;
		e.createdAt = now();
		e.id = LedgerStore.insert(e);
		DivisionStore.addComment("LEDGER", e.id, u.id, u.displayName, u.nameForDebate(),
				"Proposed this pair for the ledger. Two sources attached, waiting for someone to re-check them.", now());
		return e;
	}

	public int recheck(long ledgerId, boolean on) {
		if (on) {
			LedgerStore.addRecheck(ledgerId);
		} else {
			LedgerStore.removeRecheck(ledgerId);
		}
		LedgerEntry e = LedgerStore.byId(ledgerId);
		if (e != null && e.rechecks >= 3 && !e.verified()) {
			LedgerStore.setStatus(ledgerId, "verified");
		}
		if (e != null && e.rechecks < 3 && e.verified()) {
			LedgerStore.setStatus(ledgerId, "awaiting review");
		}
		LedgerEntry again = LedgerStore.byId(ledgerId);
		return again == null ? 0 : again.rechecks;
	}

	public synchronized int closeDueDivisions() {
		List<Bill> due = BillStore.dueOpen(System.currentTimeMillis());
		for (Bill b : due) {
			Tally t = tally(b.id);
			String verdict;
			if (t.total() == 0) {
				verdict = "CLOSED (no division)";
			} else if (t.ayes > t.nays) {
				verdict = "PASSED";
			} else {
				verdict = "REJECTED";
			}
			BillStore.setStatus(b.id, verdict);
			DivisionStore.addComment("BILL", b.id, 0, "THE FLOOR", "system",
					"Division closed at " + now() + ". " + t.line() + "  ==>  " + verdict, now());
		}
		return due.size();
	}

	public String nextCloseLine() {
		List<Bill> open = BillStore.openOnes();
		if (open.isEmpty()) {
			return "no divisions open right now";
		}
		PriorityQueue<Bill> pq = new PriorityQueue<Bill>(Comparator.comparingLong(b -> b.closesAt));
		pq.addAll(open);
		Bill soonest = pq.peek();
		return open.size() + " open | fastest: " + Cli.cut(soonest.title, 34) + " " + soonest.clockLine();
	}

	public Map<String, int[]> bodyStats() {
		Map<String, int[]> stats = new LinkedHashMap<String, int[]>();
		for (Bill b : BillStore.all()) {
			int[] row = stats.get(b.issuer);
			if (row == null) {
				row = new int[3];
				stats.put(b.issuer, row);
			}
			Tally t = tally(b.id);
			row[0] += t.ayes;
			row[1] += t.nays;
			row[2] += debateOf(b).size();
		}
		return stats;
	}

	public String simulatePulse() {
		List<Bill> open = BillStore.openOnes();
		if (open.isEmpty()) {
			return null;
		}
		List<lgp.model.User> users = UserStore.all();
		if (users.size() < 2) {
			return null;
		}
		pulseCount++;
		int pick = rnd.nextInt(10);
		Bill b = open.get(rnd.nextInt(open.size()));
		lgp.model.User u = users.get(rnd.nextInt(users.size()));
		String shot = SHOTS[rnd.nextInt(SHOTS.length)];
		if (pick <= 3) {
			DivisionStore.addComment("BILL", b.id, u.id, u.displayName, STANDINGS[rnd.nextInt(STANDINGS.length)],
					shot, now());
			return Cli.cut(u.displayName, 14) + " entered the debate on " + b.ref;
		} else if (pick <= 7) {
			String choice = rnd.nextBoolean() ? "AYE" : "NAY";
			DivisionStore.castVote(b.id, u.id, choice, now());
			Tally t = tally(b.id);
			return u.displayName + " voted " + choice + " on " + b.ref + " -> " + t.line();
		} else if (pick == 8) {
			List<Amendment> ams = DivisionStore.allAmendments();
			if (ams.isEmpty()) {
				return null;
			}
			Amendment a = ams.get(rnd.nextInt(ams.size()));
			if (a.proposerId == u.id || DivisionStore.hasSeconded(a.id, u.id)) {
				return null;
			}
			int n = DivisionStore.second(a.id, u.id);
			return u.displayName + " seconded amendment #" + a.id + " (" + n + "/" + SECONDERS_NEEDED + ")";
		}
		List<Bill> cbs = open.stream().filter(x -> x.citizenBill()).collect(Collectors.toList());
		if (cbs.isEmpty()) {
			return null;
		}
		Bill cb = cbs.get(rnd.nextInt(cbs.size()));
		BillStore.cosign(cb.id);
		return u.displayName + " co-signed " + cb.ref + " (" + BillStore.byId(cb.id).cosignatures + " signatures)";
	}

	public int pulseCount() {
		return pulseCount;
	}

	public void exportBills(File f) {
		SessionLog.writeBoardSql(f, BillStore.all());
	}

	public void exportDebate(File f, Bill b) {
		SessionLog.writeDebate(f, b, debateOf(b));
	}

	public String threadReport() {
		StringBuilder sb = new StringBuilder();
		sb.append(Cli.padR("thread", 20) + Cli.padR("state", 14) + Cli.padR("prio", 6) + Cli.padR("daemon", 8)
				+ "what it does" + System.lineSeparator());
		sb.append(Cli.padR("thread", 20) + Cli.padR("state", 14) + Cli.padR("prio", 6) + Cli.padR("daemon", 8)
				+ "----------" + System.lineSeparator());
		for (Thread t : workers) {
			String what = t.getName().contains("clock") ? "counts down divisions, closes them"
					: (t.getName().contains("pulse") ? "pretends to be other citizens, writes to db"
							: (t.getName().contains("drain") ? "takes queued notices, prints them" : "background work"));
			sb.append(Cli.padR(t.getName(), 20) + Cli.padR(String.valueOf(t.getState()), 14)
					+ Cli.padR(String.valueOf(t.getPriority()), 6) + Cli.padR(String.valueOf(t.isDaemon()), 8) + what
					+ System.lineSeparator());
		}
		long mins = (System.currentTimeMillis() - startedAt) / 60000;
		sb.append("live thread count now: " + Thread.activeCount() + " | simulated citizen actions so far: "
				+ pulseCount + " | session up " + mins + " min");
		return sb.toString();
	}
}
