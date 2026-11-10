package lgp.api;

import java.util.*;
import lgp.db.Db;
import lgp.db.Seed;
import lgp.io.Env;

public class Writes {

	private final int maxComment = Env.getInt("MAX_COMMENT", 600);
	private final int secondersNeeded = Env.getInt("SECONDERS_NEEDED", 3);
	private final int minContext = Env.getInt("MIN_CONTEXT", 40);

	public Map<String, Object> vote(long billId, Signer me, Map<String, Object> body) {
		Map<String, Object> bill = needBill(billId);
		String side = str(body, "side", "").trim().toUpperCase();
		if (!"AYE".equals(side) && !"NAY".equals(side)) {
			throw new Problems.BadInput("side", "Say aye or nay.");
		}
		openOrThrow(bill);
		Db.tx(() -> {
			Db.upd("delete from votes where bill_id=? and user_id=?", billId, me.id);
			Db.ins("insert into votes(bill_id,user_id,choice) values(?,?,?)", billId, me.id, side);
			return null;
		});
		return Views.tally(billId, me.id);
	}

	public Map<String, Object> retractVote(long billId, Signer me) {
		needBill(billId);
		int gone = Db.upd("delete from votes where bill_id=? and user_id=?", billId, me.id);
		if (gone == 0) {
			throw new Problems.Conflict("You had not voted on this one.");
		}
		return Views.tally(billId, me.id);
	}

	public Map<String, Object> comment(Signer me, Map<String, Object> body) {
		String ref = str(body, "ref", "").trim();
		String text = str(body, "text", str(body, "body", "")).trim();
		String standing = str(body, "standing", str(body, "author", "")).trim();
		int colon = ref.indexOf(':');
		if (colon < 0) {
			throw new Problems.BadInput("ref", "A comment belongs to something, e.g. bill:1 or ledger:L-01.");
		}
		String type = ref.substring(0, colon).trim().toUpperCase();
		Long target = Seed.targetId(type, ref.substring(colon + 1).trim());
		if (target == null) {
			throw new Problems.NotFound("Nothing on the floor called " + ref + ".");
		}
		if (text.length() < 3) {
			throw new Problems.BadInput("text", "Say something first.");
		}
		if (text.length() > maxComment) {
			throw new Problems.BadInput("text",
					"Comments stop at " + maxComment + " characters - this one is " + text.length() + ".");
		}
		long id = Db.ins("insert into comments(target_type,target_id,user_id,author,standing,body) values(?,?,?,?,?,?)",
				type, target, me.id, me.name, cut(standing, 160), text);
		Map<String, Object> row = Db.one("select id, author, standing, body, posted_dt from comments where id=?",
				rs -> Json.map("id", String.valueOf(rs.getLong("id")), "author", rs.getString("author"), "standing",
						rs.getString("standing") == null ? "" : rs.getString("standing"), "text", rs.getString("body"),
						"at", Views.iso(rs.getTimestamp("posted_dt"))),
				id);
		row.put("mine", true);
		row.put("flags", 0);
		return row;
	}

	public Map<String, Object> amend(long billId, Signer me, Map<String, Object> body) {
		Map<String, Object> bill = needBill(billId);
		openOrThrow(bill);
		String wording = str(body, "wording", "").trim();
		String rationale = str(body, "rationale", "").trim();
		Long clauseCount = Db.one("select count(*) from bill_clauses where bill_id=?", rs -> rs.getLong(1), billId);
		int clauses = clauseCount == null ? 0 : clauseCount.intValue();
		int clauseNo = (int) num(body, "clauseNo", 1);
		if (wording.length() < 12) {
			throw new Problems.BadInput("wording", "Say what to delete or insert - twelve characters minimum.");
		}
		if (clauseNo < 1 || clauseNo > Math.max(1, clauses)) {
			throw new Problems.BadInput("clauseNo", "This text has " + clauses + " clause(s).");
		}
		String label = Db.one("select label from bill_clauses where bill_id=? and clause_no=?", rs -> rs.getString(1),
				billId, clauseNo);
		long id = Db.ins("insert into amendments(bill_id,clause_no,clause_label,wording,rationale,proposer_id,"
				+ "proposer_name) values(?,?,?,?,?,?,?)", billId, clauseNo, label == null ? "Clause " + clauseNo : label,
				wording, rationale, me.id, me.name);
		return Json.map("id", String.valueOf(id), "status", "Awaiting committee");
	}

	public Map<String, Object> second(long amendmentId, Signer me, boolean on) {
		Long billId = Db.one("select bill_id from amendments where id=?", rs -> rs.getLong(1), amendmentId);
		if (billId == null) {
			throw new Problems.NotFound("No amendment #" + amendmentId + ".");
		}
		openOrThrow(needBill(billId.longValue()));
		if (on) {
			Db.upd("insert ignore into amendment_seconds(amendment_id,user_id) values(?,?)", amendmentId, me.id);
		} else {
			Db.upd("delete from amendment_seconds where amendment_id=? and user_id=?", amendmentId, me.id);
		}
		Long supports = Db.one("select supports_base + (select count(*) from amendment_seconds where amendment_id=?)"
				+ " from amendments where id=?", rs -> rs.getLong(1), amendmentId, amendmentId);
		int n = supports == null ? 0 : supports.intValue();
		Db.upd("update amendments set status=? where id=?", n >= secondersNeeded ? "Seconded" : "Awaiting committee",
				amendmentId);
		return Json.map("supports", n, "secondedByMe", on, "status", n >= secondersNeeded ? "Seconded" : "Awaiting committee");
	}

	public Map<String, Object> tableBill(Signer me, Map<String, Object> body) {
		String title = cut(str(body, "title", str(body, "name", "")).trim(), 180);
		String summary = cut(str(body, "desc", str(body, "summary", "")).trim(), 4000);
		String operative = str(body, "body", str(body, "operative", "")).trim();
		String org = cut(str(body, "org", "citizen"), 8);
		String category = cut(str(body, "category", ""), 64);
		String alias = cut(str(body, "alias", ""), 120);
		int minutes = (int) num(body, "openMinutes", Env.getInt("BILL_OPEN_MINUTES", 2880));
		if (title.length() < 6) {
			throw new Problems.BadInput("title", "A bill needs a name of at least six characters.");
		}
		if (summary.length() < 40) {
			throw new Problems.BadInput("desc",
					"Say what it does in at least 40 characters - this is " + summary.length() + ".");
		}
		if (operative.length() < 80) {
			throw new Problems.BadInput("body",
					"The operative text is only " + operative.length() + " characters. Give the clauses something to work with.");
		}
		String ref = nextBillRef();
		long closesAt = System.currentTimeMillis() + minutes * 60000L;
		long id = Db.tx(() -> {
			long billId = Db.ins("insert into bills(org,org_label,ref,name,blurb,due_label,closes_at,base_ayes,base_noes,"
					+ "sponsor,summary_lead,bullets,status,origin,category,alias) values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
					org.isEmpty() ? "citizen" : org, "Citizen's bench", ref, title, summary,
					"closes in " + (minutes / 60) + "h", closesAt, 0, 0, me.name, summary, "", "OPEN", "citizen",
					category.isEmpty() ? null : category, alias.isEmpty() ? null : alias);
			int no = 0;
			for (String piece : operative.split("\\n\\s*\\n")) {
				if (!piece.trim().isEmpty()) {
					no++;
					Db.ins("insert into bill_clauses(bill_id,clause_no,label,heading,body) values(?,?,?,?,?)", billId, no,
							"Clause " + no, "", piece.trim());
				}
			}
			return billId;
		});
		Long clauses = Db.one("select count(*) from bill_clauses where bill_id=?", rs -> rs.getLong(1), id);
		return Json.map("id", String.valueOf(id), "ref", ref, "clauses", clauses == null ? 0 : clauses.intValue(),
				"seed", false, "status", "draft");
	}

	public Map<String, Object> cosign(long billId, Signer me) {
		needBill(billId);
		Db.upd("update bills set cosignatures = cosignatures + 1 where id=?", billId);
		Long n = Db.one("select cosignatures from bills where id=?", rs -> rs.getLong(1), billId);
		return Json.map("cosignatures", n == null ? 0 : n.intValue());
	}

	public Map<String, Object> fileLedger(Signer me, Map<String, Object> body) {
		String person = cut(str(body, "person", "").trim(), 120);
		String role = cut(str(body, "role", str(body, "office", "")).trim(), 80);
		String thenQuote = str(body, "thenQuote", "").trim();
		String nowQuote = str(body, "nowQuote", "").trim();
		String context = str(body, "context", "").trim();
		if (person.isEmpty()) {
			throw new Problems.BadInput("person", "Whose record is this?");
		}
		if (thenQuote.length() < 12 || nowQuote.length() < 12) {
			throw new Problems.BadInput("thenQuote", "Both halves of the pair need quoting in full.");
		}
		if (context.length() < minContext) {
			throw new Problems.BadInput("context",
					"Explain the reversal in at least " + minContext + " characters - this is " + context.length() + ".");
		}
		String ref = nextLedgerRef();
		long id = Db.tx(() -> {
			long pair = Db.ins("insert into ledger(ref,person,role,org,then_date,then_quote,now_date,now_quote,now_tag,"
					+ "context,status,checks_base,origin,filed_by) values(?,?,?,?,?,?,?,?,?,?,?,?,?,?)", ref, person, role,
					cut(str(body, "org", "other"), 8), str(body, "thenDate", "").trim(), thenQuote,
					str(body, "nowDate", "").trim(), nowQuote, cut(str(body, "nowTag", "").trim(), 32), context,
					"awaiting review", 0, "citizen", me.id);
			addSource(pair, "then", str(body, "thenLabel", ""), str(body, "thenUrl", ""));
			addSource(pair, "now", str(body, "nowLabel", ""), str(body, "nowUrl", ""));
			return pair;
		});
		return Json.map("id", ref, "rowId", String.valueOf(id), "status", "awaiting review", "checks", 0, "seed", false);
	}

	private static void addSource(long ledgerId, String side, String label, String url) {
		if (label.trim().isEmpty() && url.trim().isEmpty()) {
			return;
		}
		Db.ins("insert into ledger_sources(ledger_id,side,label,url,ord) values(?,?,?,?,?)", ledgerId, side,
				cut(label.trim(), 160), cut(url.trim(), 400), 0);
	}

	public Map<String, Object> verify(String refOrId, Signer me, boolean on) {
		Map<String, Object> pair = needLedger(refOrId);
		String rowId = String.valueOf(pair.get("rowId"));
		int checks;
		if (on) {
			Db.upd("insert ignore into verifies(ledger_id,user_id) values(?,?)", rowId, me.id);
		} else {
			Db.upd("delete from verifies where ledger_id=? and user_id=?", rowId, me.id);
		}
		Long counted = Db.one("select checks_base + (select count(*) from verifies where ledger_id=?)"
				+ " from ledger where id=?", rs -> rs.getLong(1), rowId, rowId);
		checks = counted == null ? 0 : counted.intValue();
		// one pair is only called verified once a dozen strangers have looked, a citizen filing starts it idle
		Db.upd("update ledger set status=? where id=? and origin='citizen'", checks >= 12 ? "verified" : "awaiting review",
				rowId);
		Map<String, Object> again = needLedger(refOrId);
		return Json.map("checks", again.get("checks"), "verifiedByMe", on, "status", again.get("status"));
	}

	public Map<String, Object> report(Signer me, Map<String, Object> body) {
		String kind = cut(str(body, "kind", "").trim().toLowerCase(), 16);
		String refId = cut(str(body, "refId", str(body, "ref_id", "")).trim(), 24);
		String reason = cut(str(body, "reason", "").trim(), 64);
		String note = str(body, "note", "").trim();
		if (kind.isEmpty() || refId.isEmpty()) {
			throw new Problems.BadInput("kind", "Say what you are reporting: bill, ledger, wiretap or comment.");
		}
		if (note.length() > 500) {
			throw new Problems.BadInput("note", "Five hundred characters is plenty for a flag.");
		}
		if (tooOften("report:" + me.id, Env.getInt("MAX_REPORTS_PER_HOUR", 6))) {
			throw new Problems.TooOften(
					"You have flagged several things in the last hour. The moderator queue is short; try again later.");
		}
		long id = Db.ins("insert into reports(kind,ref_id,reason,note,user_id) values(?,?,?,?,?)", kind, refId, reason,
				note.isEmpty() ? null : note, me.id);
		return Json.map("id", String.valueOf(id), "reported", true);
	}

	public Map<String, Object> subscribe(Map<String, Object> body) {
		String email = str(body, "email", "").trim();
		String cadence = cut(str(body, "cadence", "weekly"), 24);
		if (!looksLikeEmail(email)) {
			throw new Problems.BadInput("email", "That is not an address the paper can be posted to.");
		}
		if (tooOften("sub:" + email.toLowerCase(), Env.getInt("MAX_SUBS_PER_HOUR", 20))) {
			throw new Problems.TooOften("That address has just been submitted several times. Try again in a moment.");
		}
		if (!Db.rows("select id from subscriptions where email=?", rs -> rs.getLong(1), email).isEmpty()) {
			throw new Problems.Conflict("That address is already on the order paper.");
		}
		Db.ins("insert into subscriptions(email,cadence) values(?,?)", email.toLowerCase(), cadence);
		return Json.map("email", email, "onThePaper", true);
	}

	private Map<String, Object> needBill(long id) {
		Map<String, Object> bill = Db.one("select id,name,status,closes_at from bills where id=?",
				rs -> Json.map("id", rs.getLong("id"), "name", rs.getString("name"), "status", rs.getString("status"),
						"closesAt", rs.getLong("closes_at")),
				id);
		if (bill == null) {
			throw new Problems.NotFound("No bill with id " + id + ".");
		}
		return bill;
	}

	private Map<String, Object> needLedger(String refOrId) {
		Map<String, Object> pair = Db.one("select id,ref,status from ledger where ref=? or id=?",
				rs -> Json.map("rowId", String.valueOf(rs.getLong("id")), "id", rs.getString("ref"), "status",
						rs.getString("status")),
				refOrId, refOrId);
		if (pair == null) {
			throw new Problems.NotFound("No ledger pair called " + refOrId + ".");
		}
		return pair;
	}

	private static void openOrThrow(Map<String, Object> bill) {
		boolean open = "OPEN".equalsIgnoreCase(String.valueOf(bill.get("status")))
				&& ((Number) bill.get("closesAt")).longValue() > System.currentTimeMillis();
		if (!open) {
			throw new Problems.Closed("That division closed. The record is frozen.");
		}
	}

	private String nextBillRef() {
		String prefix = "CB-" + java.time.LocalDate.now().getYear() + "-";
		Long used = Db.one("select count(*) from bills where ref like ?", rs -> rs.getLong(1), prefix + "%");
		int seq = (used == null ? 0 : used.intValue()) + 1;
		String ref = prefix + String.format("%04d", seq);
		while (!Db.rows("select id from bills where ref=?", rs -> rs.getLong(1), ref).isEmpty()) {
			seq++;
			ref = prefix + String.format("%04d", seq);
		}
		return ref;
	}

	private String nextLedgerRef() {
		Long highest = Db.one("select max(cast(substring(ref,3) as unsigned)) from ledger where ref like 'L-%'",
				rs -> rs.getLong(1));
		int seq = (highest == null ? 0 : highest.intValue()) + 1;
		String ref = String.format("L-%02d", seq);
		while (!Db.rows("select id from ledger where ref=?", rs -> rs.getLong(1), ref).isEmpty()) {
			seq++;
			ref = String.format("L-%02d", seq);
		}
		return ref;
	}

	private static boolean looksLikeEmail(String s) {
		if (s.length() < 6 || s.length() > 190) {
			return false;
		}
		int at = s.indexOf('@');
		int dot = s.indexOf('.', at + 1);
		return at > 0 && dot > at + 1 && dot < s.length() - 1 && !s.contains(" ");
	}

	private final Map<String, ArrayList<Long>> hits = new java.util.concurrent.ConcurrentHashMap<String, ArrayList<Long>>();

	private boolean tooOften(String key, int cap) {
		long now = System.currentTimeMillis();
		ArrayList<Long> at = hits.get(key);
		if (at == null) {
			at = new ArrayList<Long>();
			hits.put(key, at);
		}
		synchronized (at) {
			while (!at.isEmpty() && now - at.get(0) > 3600000L) {
				at.remove(0);
			}
			if (at.size() >= cap) {
				return true;
			}
			at.add(now);
			return false;
		}
	}

	private static String str(Map<String, Object> m, String key, String def) {
		Object v = m.get(key);
		return v == null ? def : String.valueOf(v);
	}

	private static long num(Map<String, Object> m, String key, long def) {
		Object v = m.get(key);
		if (v instanceof Number) {
			return ((Number) v).longValue();
		}
		if (v == null) {
			return def;
		}
		try {
			return Long.parseLong(String.valueOf(v).trim());
		} catch (NumberFormatException e) {
			return def;
		}
	}

	private static String cut(String s, int max) {
		if (s == null) {
			return null;
		}
		return s.length() <= max ? s : s.substring(0, max);
	}
}
