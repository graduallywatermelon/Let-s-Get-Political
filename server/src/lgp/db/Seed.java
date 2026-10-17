package lgp.db;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.sql.Timestamp;
import java.time.OffsetDateTime;
import java.util.*;
import lgp.api.Json;
import lgp.io.Env;

public final class Seed {

	private Seed() {
	}

	@SuppressWarnings("unchecked")
	private static Map<String, Object> obj(Object o) {
		return o instanceof Map ? (Map<String, Object>) o : new LinkedHashMap<String, Object>();
	}

	@SuppressWarnings("unchecked")
	private static List<Object> arr(Object o) {
		return o instanceof List ? (List<Object>) o : new ArrayList<Object>();
	}

	private static String s(Map<String, Object> m, String key) {
		Object v = m.get(key);
		return v == null ? "" : String.valueOf(v);
	}

	private static int n(Map<String, Object> m, String key) {
		Object v = m.get(key);
		if (v instanceof Number) {
			return ((Number) v).intValue();
		}
		try {
			return Integer.parseInt(String.valueOf(v).replaceAll("[^0-9-]", ""));
		} catch (RuntimeException e) {
			return 0;
		}
	}

	private static Timestamp ts(String iso) {
		try {
			return Timestamp.from(OffsetDateTime.parse(iso).toInstant());
		} catch (RuntimeException e) {
			return new Timestamp(System.currentTimeMillis());
		}
	}

	private static List<String> lines(Object o) {
		List<String> out = new ArrayList<String>();
		for (Object x : arr(o)) {
			out.add(String.valueOf(x));
		}
		return out;
	}

	public static void run() {
		if (Db.count("bills") > 0 && !Env.resetOn()) {
			System.out.println("the floor already has " + Db.count("bills") + " bills, leaving the data alone (RESET=1 to reload)");
			return;
		}
		File f = new File(Env.get("SEED_FILE", "seed/web.json"));
		if (!f.exists()) {
			System.out.println("no " + f + " to seed from. run: node scripts/export-seed.mjs");
			return;
		}
		if (Env.resetOn()) {
			wipe();
		}
		Map<String, Object> root;
		try {
			byte[] raw = Files.readAllBytes(f.toPath());
			root = Json.readObject(new String(raw, StandardCharsets.UTF_8));
		} catch (Exception e) {
			System.out.println("could not read " + f + " : " + e.getMessage());
			return;
		}

		int bills = bills(arr(root.get("bills")));
		int ledger = ledger(arr(root.get("ledger")));
		int amendments = amendments(arr(root.get("amendments")));
		int comments = comments(arr(root.get("comments")));
		Map<String, Object> wire = obj(root.get("wiretap"));
		int dispatches = wiretap(wire);

		System.out.println("seeded the floor: " + bills + " bills, " + Db.count("bill_clauses") + " clauses, " + ledger
				+ " ledger pairs, " + amendments + " amendments, " + comments + " comments, " + dispatches
				+ " wiretap dispatches");
	}

	private static void wipe() {
		Db.exec("set foreign_key_checks=0");
		String[] tables = { "comments", "votes", "amendment_seconds", "amendments", "bill_clauses", "bills",
				"ledger_sources", "verifies", "ledger", "reports", "subscriptions", "wiretap_items", "wiretap_streams",
				"wiretap_ticker", "sittings", "sessions", "users" };
		for (String t : tables) {
			Db.exec("truncate table " + t);
		}
		Db.exec("set foreign_key_checks=1");
		System.out.println("emptied every table, seeding fresh from the web copy");
	}

	private static int bills(List<Object> list) {
		long soon = System.currentTimeMillis();
		for (Object o : list) {
			Map<String, Object> b = obj(o);
			long closes = soon + n(b, "openDays") * 86400000L;
			Db.ins("insert into bills(id,org,org_label,ref,name,blurb,due_label,closes_at,base_ayes,base_noes,"
					+ "sponsor,procedure_,reading,summary_lead,bullets,status,origin)"
					+ " values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
					n(b, "id"), s(b, "org"), s(b, "orgLabel"), s(b, "ref"), s(b, "name"), s(b, "desc"), s(b, "dueLabel"),
					closes, n(b, "baseAyes"), n(b, "baseNoes"), s(b, "sponsor"), s(b, "procedure"), s(b, "reading"),
					s(b, "summaryLead"), String.join("\n", lines(b.get("bullets"))), "OPEN", "web");
			int no = 0;
			for (Object c : arr(b.get("clauses"))) {
				Map<String, Object> clause = obj(c);
				no++;
				Db.ins("insert into bill_clauses(bill_id,clause_no,label,heading,body) values(?,?,?,?,?)", n(b, "id"),
						no, s(clause, "label"), s(clause, "heading"), String.join("\n\n", lines(clause.get("paragraphs"))));
			}
		}
		return list.size();
	}

	private static int ledger(List<Object> list) {
		for (Object o : list) {
			Map<String, Object> e = obj(o);
			long id = Db.ins("insert into ledger(ref,person,role,org,then_date,then_quote,now_date,now_quote,now_tag,"
					+ "context,status,checks_base,origin) values(?,?,?,?,?,?,?,?,?,?,?,?,?)", s(e, "id"), s(e, "person"),
					s(e, "role"), s(e, "org"), s(e, "thenDate"), s(e, "thenQuote"), s(e, "nowDate"), s(e, "nowQuote"),
					s(e, "nowTag"), s(e, "context"), s(e, "status"), n(e, "checks"), "web");
			sources(id, "then", arr(e.get("thenSrcs")));
			sources(id, "now", arr(e.get("nowSrcs")));
		}
		return list.size();
	}

	private static void sources(long ledgerId, String side, List<Object> list) {
		int ord = 0;
		for (Object o : list) {
			Map<String, Object> src = obj(o);
			Db.ins("insert into ledger_sources(ledger_id,side,label,url,ord) values(?,?,?,?,?)", ledgerId, side,
					s(src, "label"), s(src, "url"), ord);
			ord++;
		}
	}

	private static int amendments(List<Object> list) {
		for (Object o : list) {
			Map<String, Object> a = obj(o);
			int billId = n(a, "billId");
			String label = s(a, "clause");
			Long clauseNo = Db.one("select clause_no from bill_clauses where bill_id=? and label=? order by clause_no",
					rs -> rs.getLong(1), billId, label);
			Db.ins("insert into amendments(bill_id,clause_no,clause_label,wording,rationale,proposer_name,status,"
					+ "supports_base,created_dt) values(?,?,?,?,?,?,?,?,?)", billId, clauseNo == null ? 1 : clauseNo,
					label, s(a, "wording"), s(a, "rationale"), s(a, "author"), s(a, "status"), n(a, "supports"),
					ts(s(a, "at")));
		}
		return list.size();
	}

	private static int comments(List<Object> list) {
		for (Object o : list) {
			Map<String, Object> c = obj(o);
			String ref = s(c, "ref");
			int colon = ref.indexOf(':');
			if (colon < 0) {
				continue;
			}
			String type = ref.substring(0, colon).toUpperCase();
			Long target = targetId(type, ref.substring(colon + 1).trim());
			if (target == null) {
				continue;
			}
			Db.ins("insert into comments(target_type,target_id,author,body,posted_dt) values(?,?,?,?,?)", type, target,
					s(c, "author"), s(c, "text"), ts(s(c, "at")));
		}
		return list.size();
	}

	private static int wiretap(Map<String, Object> wire) {
		for (Object o : arr(wire.get("feed"))) {
			Map<String, Object> w = obj(o);
			String filed = s(w, "filed");
			Db.ins("insert into wiretap_items(slug,kind,country,code,place,filed_label,headline,standfirst,body,"
					+ "figures,sources,origin,filed_dt) values(?,?,?,?,?,?,?,?,?,?,?,?,?)", s(w, "id"), s(w, "kind"),
					s(w, "country"), s(w, "code"), s(w, "place"), filed, s(w, "headline"), s(w, "standfirst"),
					Json.write(arr(w.get("body"))), Json.write(arr(w.get("figures"))), Json.write(arr(w.get("srcs"))),
					"web", ts(filed));
		}
		int ord = 0;
		for (Object o : arr(wire.get("streams"))) {
			Map<String, Object> st = obj(o);
			Db.ins("insert into wiretap_streams(feed,video_id,title,note,url,standing,ord) values(?,?,?,?,?,?,?)",
					s(st, "feed"), s(st, "videoId"), s(st, "title"), s(st, "note"), s(st, "url"), s(st, "standing"), ord);
			ord++;
		}
		ord = 0;
		for (String line : lines(wire.get("ticker"))) {
			Db.ins("insert into wiretap_ticker(line,ord) values(?,?)", line, ord);
			ord++;
		}
		ord = 0;
		for (Object o : arr(wire.get("sittings"))) {
			List<String> pair = lines(o);
			String day = pair.isEmpty() ? "" : pair.get(0);
			String note = pair.size() > 1 ? pair.get(1) : "";
			Db.ins("insert into sittings(day_label,note,ord) values(?,?,?)", "Day " + (ord + 1) + " Â· " + day, note, ord);
			ord++;
		}
		return arr(wire.get("feed")).size();
	}

	// "1" for a bill, "L-01" for a ledger pair, a wiretap slug for a dispatch
	public static Long targetId(String type, String id) {
		if ("BILL".equals(type)) {
			return Db.one("select id from bills where id=?", rs -> rs.getLong(1), id);
		}
		if ("LEDGER".equals(type)) {
			return Db.one("select id from ledger where ref=? or id=?", rs -> rs.getLong(1), id, id);
		}
		if ("WIRETAP".equals(type)) {
			return Db.one("select id from wiretap_items where slug=?", rs -> rs.getLong(1), id);
		}
		return null;
	}
}
