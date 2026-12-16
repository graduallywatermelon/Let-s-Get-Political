package lgp.api;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.ZoneId;
import java.util.*;
import lgp.db.Db;
import lgp.io.Env;

public final class Views {

	private Views() {
	}

	private static String nz(String s) {
		return s == null ? "" : s;
	}

	private static final String WIRE_JOIN = " left join wiretap_desks d on d.desk_key"
			+ " = substring_index(w.source_key, '-', 1)";

	private static final String LEAD_JOIN = " left join wiretap_leads l on l.story_key = w.story_key";

	public static class Slice {
		public final List<Map<String, Object>> rows;
		public final long total;

		Slice(List<Map<String, Object>> rows, long total) {
			this.rows = rows;
			this.total = total;
		}
	}

	static int[] window(String size, String page) {
		int n = number(size, 0);
		if (n < 0) {
			n = 0;
		}
		n = Math.min(n, Env.getInt("PAGE_MAX", 500));
		int p = number(page, 1);
		if (p < 1) {
			p = 1;
		}
		return new int[] { n, (p - 1) * n };
	}

	private static int number(String text, int dflt) {
		if (text == null || text.trim().isEmpty()) {
			return dflt;
		}
		try {
			return Integer.parseInt(text.trim());
		} catch (NumberFormatException e) {
			return dflt;
		}
	}

	static String iso(Timestamp t) {
		if (t == null) {
			return null;
		}
		return t.toLocalDateTime().atZone(ZoneId.systemDefault()).toOffsetDateTime().toString();
	}

	private static long now() {
		return System.currentTimeMillis();
	}

	private static long signedIn(Long me) {
		return me == null ? -1L : me.longValue();
	}

	private static int percent(int ayes, int noes) {
		int total = ayes + noes;
		return total == 0 ? 50 : (int) Math.round(100.0 * ayes / total);
	}

	private static String liveState(String status, long closesAt) {
		return "OPEN".equalsIgnoreCase(status) && closesAt > now() ? "live" : "closed";
	}

	private static List<Object> lines(String text) {
		List<Object> out = new ArrayList<Object>();
		if (text != null) {
			for (String piece : text.split("\\n")) {
				if (!piece.trim().isEmpty()) {
					out.add(piece.trim());
				}
			}
		}
		return out;
	}

	private static List<Object> paragraphs(String text) {
		List<Object> out = new ArrayList<Object>();
		if (text != null) {
			for (String piece : text.split("\\n\\s*\\n")) {
				if (!piece.trim().isEmpty()) {
					out.add(piece.trim());
				}
			}
		}
		return out;
	}

	private static final String BILL_FROM = " from bills b";

	private static final String BILL_SQL = "select b.*,"
			+ " (select count(*) from comments c where c.target_type='BILL' and c.target_id=b.id) as n_comments,"
			+ " (select count(*) from reports r where r.kind='bill' and r.ref_id=cast(b.id as char)) as n_flags,"
			+ " (select count(*) from votes v where v.bill_id=b.id and v.user_id=?) as voted,"
			+ " (select count(*) from votes va where va.bill_id=b.id and va.choice='AYE') as real_ayes,"
			+ " (select count(*) from votes vn where vn.bill_id=b.id and vn.choice='NAY') as real_noes" + BILL_FROM;

	private static Map<String, Object> billRow(ResultSet rs) throws SQLException {
		int ayes = rs.getInt("base_ayes") + rs.getInt("real_ayes");
		int noes = rs.getInt("base_noes") + rs.getInt("real_noes");
		String origin = nz(rs.getString("origin"));
		Map<String, Object> m = Json.map("id", String.valueOf(rs.getLong("id")), "seed",
				!"citizen".equalsIgnoreCase(origin), "org", nz(rs.getString("org")), "orgLabel",
				nz(rs.getString("org_label")), "ref", nz(rs.getString("ref")), "due", nz(rs.getString("due_label")),
				"name", nz(rs.getString("name")), "desc", nz(rs.getString("blurb")), "meter", percent(ayes, noes),
				"ayes", ayes, "noes", noes, "status", liveState(rs.getString("status"), rs.getLong("closes_at")),
				"stage", nz(rs.getString("reading")), "sponsor", nz(rs.getString("sponsor")), "at",
				iso(rs.getTimestamp("tabled_dt")), "closesAt", rs.getLong("closes_at"), "cosignatures",
				rs.getInt("cosignatures"), "origin", origin, "category", nz(rs.getString("category")), "alias",
				nz(rs.getString("alias")), "comments", rs.getInt("n_comments"), "flags", rs.getInt("n_flags"),
				"voted", rs.getInt("voted") > 0);
		return m;
	}

	public static Slice bills(String org, String q, String status, Long me, String size, String page) {
		StringBuilder where = new StringBuilder(" where 1=1");
		List<Object> filters = new ArrayList<Object>();
		if (org != null && !org.isEmpty() && !"all".equals(org)) {
			where.append(" and lower(b.org)=?");
			filters.add(org.toLowerCase());
		}
		if ("live".equals(status)) {
			where.append(" and lower(b.status)='open' and b.closes_at > ?");
			filters.add(now());
		} else if ("closed".equals(status)) {
			where.append(" and not (lower(b.status)='open' and b.closes_at > ?)");
			filters.add(now());
		}
		if (q != null && !q.trim().isEmpty()) {
			where.append(" and (b.name like ? or b.blurb like ? or b.ref like ?)");
			String like = "%" + q.trim() + "%";
			filters.add(like);
			filters.add(like);
			filters.add(like);
		}
		int[] win = window(size, page);
		List<Object> args = new ArrayList<Object>();
		args.add(signedIn(me));
		args.addAll(filters);
		args.add(now());
		StringBuilder sql = new StringBuilder(BILL_SQL).append(where)
				.append(" order by case when lower(b.status)='open' and b.closes_at > ? then 0 else 1 end,")
				.append(" b.closes_at asc, b.id asc");
		if (win[0] > 0) {
			sql.append(" limit ? offset ?");
			args.add(Integer.valueOf(win[0]));
			args.add(Integer.valueOf(win[1]));
		}
		List<Map<String, Object>> rows = Db.rows(sql.toString(), rs -> billRow(rs), args.toArray());
		return new Slice(rows, counted(win, "select count(*)" + BILL_FROM, where, filters));
	}

	private static long counted(int[] win, String head, StringBuilder where, List<Object> filters) {
		if (win[0] <= 0) {
			return -1L;
		}
		Long n = Db.one(head + where, rs2 -> Long.valueOf(rs2.getLong(1)), filters.toArray());
		return n == null ? 0L : n.longValue();
	}

	@SuppressWarnings("unchecked")
	public static Map<String, Object> bill(long id, Long me) {
		Map<String, Object> b = Db.one(BILL_SQL + " where b.id=?", rs -> billRow(rs), signedIn(me), id);
		if (b == null) {
			return null;
		}
		Map<String, Object> doc = Db.one("select summary_lead, bullets, procedure_, reading from bills where id=?",
				rs -> Json.map("summaryLead", nz(rs.getString("summary_lead")), "bullets", lines(rs.getString("bullets")),
						"procedure", nz(rs.getString("procedure_")), "reading", nz(rs.getString("reading"))),
				id);
		if (doc != null) {
			b.putAll(doc);
		}
		List<Map<String, Object>> clauses = clauses(id);
		b.put("clauses", clauses);
		StringBuilder all = new StringBuilder();
		for (Map<String, Object> c : clauses) {
			all.append(c.get("h")).append("\n");
			for (Object p : (List<Object>) c.get("p")) {
				all.append(p).append("\n\n");
			}
		}
		b.put("body", all.toString().trim());
		return b;
	}

	public static List<Map<String, Object>> clauses(long billId) {
		return Db.rows("select label, heading, body from bill_clauses where bill_id=? order by clause_no asc",
				rs -> Json.map("n", nz(rs.getString("label")), "h", nz(rs.getString("heading")), "p",
						paragraphs(rs.getString("body"))),
				billId);
	}

	public static Map<String, Object> tally(long billId, Long me) {
		Map<String, Object> t = Db.one(
				"select b.base_ayes, b.base_noes,"
						+ " (select count(*) from votes va where va.bill_id=b.id and va.choice='AYE') as real_ayes,"
						+ " (select count(*) from votes vn where vn.bill_id=b.id and vn.choice='NAY') as real_noes,"
						+ " (select v.choice from votes v where v.bill_id=b.id and v.user_id=?) as mine"
						+ " from bills b where b.id=?",
				rs -> Json.map("mine", rs.getString("mine") == null ? null : rs.getString("mine").toLowerCase(), "ayes",
						rs.getInt("base_ayes") + rs.getInt("real_ayes"), "noes",
						rs.getInt("base_noes") + rs.getInt("real_noes")),
				signedIn(me), billId);
		if (t == null) {
			return null;
		}
		t.put("pct", percent((Integer) t.get("ayes"), (Integer) t.get("noes")));
		return t;
	}

	private static final String AMEND_SQL = "select a.*,"
			+ " (select count(*) from amendment_seconds s where s.amendment_id=a.id) as extra,"
			+ " (select count(*) from amendment_seconds s2 where s2.amendment_id=a.id and s2.user_id=?) as mine"
			+ " from amendments a";

	public static List<Map<String, Object>> amendments(long billId, Long me) {
		return Db.rows(AMEND_SQL + " where a.bill_id=? order by a.id asc", rs -> amendRow(rs), signedIn(me), billId);
	}

	private static Map<String, Object> amendRow(ResultSet rs) throws SQLException {
		return Json.map("id", String.valueOf(rs.getLong("id")), "billId", String.valueOf(rs.getLong("bill_id")),
				"clause", nz(rs.getString("clause_label")), "clauseNo", rs.getInt("clause_no"), "wording",
				nz(rs.getString("wording")), "rationale", nz(rs.getString("rationale")), "author",
				nz(rs.getString("proposer_name")), "status", nz(rs.getString("status")), "supports",
				rs.getInt("supports_base") + rs.getInt("extra"), "secondedByMe", rs.getInt("mine") > 0,
				"ownIncluded", true, "at", iso(rs.getTimestamp("created_dt")));
	}

	public static Slice comments(String type, long targetId, Long me, String size, String page) {
		int[] win = window(size, page);
		int cap = win[0] > 0 ? win[0] : Env.getInt("MAX_COMMENTS", 300);
		List<Map<String, Object>> rows = Db.rows("select c.*,"
				+ " (select count(*) from reports r where r.kind='comment' and r.ref_id=cast(c.id as char)) as n_flags"
				+ " from comments c where c.target_type=? and c.target_id=?"
				+ " order by c.posted_dt asc, c.id asc limit ? offset ?",
				rs -> Json.map("id", String.valueOf(rs.getLong("id")), "author", nz(rs.getString("author")), "standing",
						nz(rs.getString("standing")), "text", nz(rs.getString("body")), "at",
						iso(rs.getTimestamp("posted_dt")), "mine", mine(rs, me), "flags", rs.getInt("n_flags")),
				type.toUpperCase(), Long.valueOf(targetId), Integer.valueOf(cap), Integer.valueOf(win[1]));
		if (win[0] <= 0) {
			return new Slice(rows, -1L);
		}
		Long left = Db.one("select count(*) from comments where target_type=? and target_id=?",
				rs2 -> Long.valueOf(rs2.getLong(1)), type.toUpperCase(), Long.valueOf(targetId));
		return new Slice(rows, left == null ? 0L : left.longValue());
	}

	private static boolean mine(ResultSet rs, Long me) throws SQLException {
		long authorId = rs.getLong("user_id");
		return me != null && authorId == me.longValue() && !rs.wasNull();
	}

	private static final String LEDGER_FROM = " from ledger l";

	private static final String LEDGER_SQL = "select l.*,"
			+ " (select count(*) from comments c where c.target_type='LEDGER' and c.target_id=l.id) as n_comments,"
			+ " (select count(*) from verifies v where v.ledger_id=l.id) as extra_checks,"
			+ " (select count(*) from verifies v2 where v2.ledger_id=l.id and v2.user_id=?) as mine" + LEDGER_FROM;

	private static Map<String, Object> ledgerRow(ResultSet rs) throws SQLException {
		Map<String, Object> m = new LinkedHashMap<String, Object>();
		m.put("rowId", Long.valueOf(rs.getLong("id")));
		m.put("id", nz(rs.getString("ref")));
		m.put("person", nz(rs.getString("person")));
		m.put("role", nz(rs.getString("role")));
		m.put("org", nz(rs.getString("org")));
		m.put("then", Json.map("date", nz(rs.getString("then_date")), "quote", nz(rs.getString("then_quote"))));
		m.put("now", Json.map("date", nz(rs.getString("now_date")), "quote", nz(rs.getString("now_quote")), "tag",
				nz(rs.getString("now_tag"))));
		m.put("context", nz(rs.getString("context")));
		m.put("status", nz(rs.getString("status")));
		m.put("checks", rs.getInt("checks_base") + rs.getInt("extra_checks"));
		m.put("verifiedByMe", rs.getInt("mine") > 0);
		m.put("comments", rs.getInt("n_comments"));
		m.put("seed", !"citizen".equalsIgnoreCase(nz(rs.getString("origin"))));
		m.put("at", iso(rs.getTimestamp("created_dt")));
		return m;
	}

	public static Slice ledger(String org, String q, Long me, String size, String page) {
		StringBuilder where = new StringBuilder(" where 1=1");
		List<Object> filters = new ArrayList<Object>();
		if (org != null && !org.isEmpty() && !"all".equals(org)) {
			where.append(" and lower(l.org)=?");
			filters.add(org.toLowerCase());
		}
		if (q != null && !q.trim().isEmpty()) {
			where.append(" and (l.person like ? or l.then_quote like ? or l.now_quote like ? or l.context like ?)");
			String like = "%" + q.trim() + "%";
			filters.add(like);
			filters.add(like);
			filters.add(like);
			filters.add(like);
		}
		int[] win = window(size, page);
		List<Object> args = new ArrayList<Object>();
		args.add(signedIn(me));
		args.addAll(filters);
		StringBuilder sql = new StringBuilder(LEDGER_SQL).append(where).append(" order by l.id asc");
		if (win[0] > 0) {
			sql.append(" limit ? offset ?");
			args.add(Integer.valueOf(win[0]));
			args.add(Integer.valueOf(win[1]));
		}
		List<Map<String, Object>> rows = Db.rows(sql.toString(), rs -> ledgerRow(rs), args.toArray());
		for (Map<String, Object> row : rows) {
			fillSources(row);
		}
		return new Slice(rows, counted(win, "select count(*)" + LEDGER_FROM, where, filters));
	}

	public static Map<String, Object> ledgerOne(String refOrId, Long me) {
		Map<String, Object> row = Db.one(LEDGER_SQL + " where l.ref=? or l.id=?", rs -> ledgerRow(rs), signedIn(me),
				refOrId, refOrId);
		if (row == null) {
			return null;
		}
		fillSources(row);
		return row;
	}

	@SuppressWarnings("unchecked")
	private static void fillSources(Map<String, Object> row) {
		Object rowId = row.remove("rowId");
		row.put("then", addSources(row.get("then"), rowId, "then"));
		row.put("now", addSources(row.get("now"), rowId, "now"));
	}

	@SuppressWarnings("unchecked")
	private static Object addSources(Object pair, Object ledgerId, String side) {
		List<Map<String, Object>> found = Db.rows(
				"select label, url from ledger_sources where ledger_id=? and side=? order by ord asc",
				rs -> Json.map("label", nz(rs.getString("label")), "url", nz(rs.getString("url"))), ledgerId, side);
		if (pair instanceof Map) {
			((Map<String, Object>) pair).put("srcs", found);
		}
		return pair;
	}

	public static List<Map<String, Object>> reports(String kind, String refId) {
		String k = kind == null ? "" : kind;
		String r = refId == null ? "" : refId;
		return Db.rows("select * from reports where (?='' or kind=?) and (?='' or ref_id=?) order by id desc limit 100",
				rs -> Json.map("id", String.valueOf(rs.getLong("id")), "kind", nz(rs.getString("kind")), "refId",
						nz(rs.getString("ref_id")), "reason", nz(rs.getString("reason")), "note", nz(rs.getString("note")),
						"at", iso(rs.getTimestamp("created_at"))),
				k, k, r, r);
	}

	private static Map<String, Object> wireRow(ResultSet rs) throws SQLException {
		String slug = nz(rs.getString("slug"));
		Long counted = Db.one("select count(*) from comments where target_type='WIRETAP' and target_id=?",
				rs2 -> rs2.getLong(1), rs.getLong("id"));
		Long flags = Db.one("select count(*) from reports where kind='wiretap' and ref_id=?", rs2 -> rs2.getLong(1),
				slug);
		return Json.map("id", slug, "kind", nz(rs.getString("kind")), "country", nz(rs.getString("country")), "code",
				nz(rs.getString("code")), "place", nz(rs.getString("place")), "filed", nz(rs.getString("filed_label")),
				"headline", nz(rs.getString("headline")), "standfirst", nz(rs.getString("standfirst")), "body",
				Json.readList(nz(rs.getString("body"))), "figures", Json.readList(nz(rs.getString("figures"))), "srcs",
				Json.readList(nz(rs.getString("sources"))), "comments", counted == null ? 0 : counted.intValue(),
				"flags", flags == null ? 0 : flags.intValue(), "origin", nz(rs.getString("origin")), "source",
				nz(rs.getString("source_key")), "filedAt", iso(rs.getTimestamp("filed_dt")),
				"deskLabel", nz(rs.getString("desk_label")), "lean", Integer.valueOf(rs.getInt("desk_lean")),
				"story", nz(rs.getString("story_key")), "peers", Integer.valueOf(rs.getInt("story_peers")), "outlets",
				Integer.valueOf(rs.getInt("story_outlets")), "lead", Integer.valueOf(rs.getInt("lead_rank")),
				"leadNote", nz(rs.getString("lead_note")));
	}

	public static Map<String, Object> wiretap(String origin, String size, String page) {
		String only = origin == null || origin.isBlank() ? "" : origin.trim().toLowerCase();
		int[] win = window(size, page);
		// one event is one slot on the wire however many desks filed it, so the count is of stories.
		// a dispatch nobody else has is its own story, keyed on its slug so it never groups with
		// another by accident
		Long found = Db.one("select count(distinct ifnull(story_key, concat('solo:', slug)))"
				+ " from wiretap_items where ?='' or origin=?", rs -> rs.getLong(1), only, only);
		int whole = found == null ? 0 : found.intValue();
		String desk = "case when w.source_key = '' then 'web' else substring_index(w.source_key, '-', 1) end";
		// each desk puts the events other outlets also filed at the front of its own queue, and
		// every round of the rotation spends itself on the most corroborated of them, so those
		// rise to the top of the feed without one desk taking it over. an event several desks filed
		// keeps a single card: the voice of the most central desk that covered it (freshest when
		// two sit at the same rating), with the rest folded in behind it and listed in full by
		// /wiretap/story/{key} when the card is opened
		List<Map<String, Object>> rows = Db.rows(
				"select v.*, row_number() over (partition by v.desk order by (v.story_outlets > 1) desc,"
						+ " v.filed_dt desc, v.id desc) as desk_slot"
						+ " from (select u.*, row_number() over (partition by"
						+ " ifnull(u.story_key, concat('solo:', u.slug))"
						+ " order by abs(u.desk_lean) asc, u.desk_lean asc,"
						+ " case when u.desk='web' then 0 else 1 end asc, u.filed_dt desc, u.id asc) as twin"
						+ " from (select w.*, " + desk + " as desk,"
						+ " d.label as desk_label, ifnull(d.lean, 0) as desk_lean,"
						+ " (select count(distinct s.source_key) from wiretap_items s"
						+ " where w.story_key is not null and s.story_key = w.story_key) as story_outlets,"
						+ " (select count(*) from wiretap_items s where w.story_key is not null and s.story_key = w.story_key) as story_peers,"
						+ " l.rank_no as lead_rank, l.note as lead_note"
						+ " from wiretap_items w" + WIRE_JOIN + LEAD_JOIN + " where (?='' or w.origin=?)) u) v"
						+ " where v.twin = 1"
						+ " order by (v.lead_rank is null) asc, ifnull(v.lead_rank, 0) asc,"
						+ " desk_slot asc, story_outlets desc, abs(desk_lean) asc, desk_lean asc,"
						+ " case when desk='web' then 0 else 1 end asc, desk asc, filed_dt desc, id asc limit ? offset ?",
				rs -> wireRow(rs), only, only, Integer.valueOf(win[0] > 0 ? win[0] : whole),
				Integer.valueOf(win[1]));
		return Json.map("items", new ArrayList<Object>(rows), "page", Integer.valueOf(win[1] > 0 ? win[1] / win[0] + 1 : 1),
				"size", Integer.valueOf(win[0]), "total", Integer.valueOf(whole), "streams", new ArrayList<Object>(Db.rows(
				"select feed, video_id, title, note, url, standing from wiretap_streams order by ord asc",
				rs -> Json.map("id", nz(rs.getString("feed")), "feed", nz(rs.getString("feed")), "videoId",
						nz(rs.getString("video_id")), "title", nz(rs.getString("title")), "note",
						nz(rs.getString("note")), "url", nz(rs.getString("url")), "standing",
						nz(rs.getString("standing"))))), "ticker", new ArrayList<Object>(
				Db.rows("select line from wiretap_ticker order by ord asc", rs -> (Object) nz(rs.getString("line")))),
				"sittings", new ArrayList<Object>(Db.rows("select day_label, note from sittings order by ord asc",
						rs -> (Object) Json.list(nz(rs.getString("day_label")), nz(rs.getString("note"))))));
	}

	public static Map<String, Object> wireStory(String key) {
		List<Map<String, Object>> rows = Db.rows("select w.*, d.label as desk_label, ifnull(d.lean, 0) as desk_lean,"
				+ " (select count(distinct s.source_key) from wiretap_items s where s.story_key = w.story_key) as story_outlets,"
				+ " (select count(*) from wiretap_items s where s.story_key = w.story_key) as story_peers,"
				+ " l.rank_no as lead_rank, l.note as lead_note"
				+ " from wiretap_items w" + WIRE_JOIN + LEAD_JOIN + " where w.story_key=?"
				+ " order by ifnull(d.lean, 0) asc, w.filed_dt desc", rs -> wireRow(rs), key);
		if (rows.isEmpty()) {
			return null;
		}
		return Json.map("story", key, "items", new ArrayList<Object>(rows));
	}

	public static Map<String, Object> wiretapOne(String slug, Long me) {
		Map<String, Object> row = Db.one("select w.*, d.label as desk_label, ifnull(d.lean, 0) as desk_lean,"
				+ " (select count(distinct s.source_key) from wiretap_items s where w.story_key is not null and s.story_key = w.story_key) as story_outlets,"
				+ " (select count(*) from wiretap_items s where w.story_key is not null and s.story_key = w.story_key) as story_peers,"
				+ " l.rank_no as lead_rank, l.note as lead_note"
				+ " from wiretap_items w" + WIRE_JOIN + LEAD_JOIN + " where w.slug=?", rs -> wireRow(rs), slug);
		if (row == null) {
			return null;
		}
		Long id = Db.one("select id from wiretap_items where slug=?", rs -> rs.getLong(1), slug);
		row.put("comments", comments("WIRETAP", id == null ? -1 : id.longValue(), me, null, null).rows.size());
		return row;
	}
}
