package lgp.db;

import java.sql.ResultSet;
import java.util.*;
import lgp.model.LedgerEntry;

public class LedgerStore {

	private static LedgerEntry map(ResultSet rs) throws java.sql.SQLException {
		LedgerEntry e = new LedgerEntry();
		e.id = rs.getLong("id");
		e.ref = rs.getString("ref");
		e.person = rs.getString("person");
		e.office = rs.getString("office");
		e.thenQuote = rs.getString("then_quote");
		e.thenDate = rs.getString("then_date");
		e.nowQuote = rs.getString("now_quote");
		e.nowDate = rs.getString("now_date");
		e.context = rs.getString("context");
		e.srcThen = rs.getString("src_then");
		e.srcNow = rs.getString("src_now");
		e.status = rs.getString("status");
		e.rechecks = rs.getInt("rechecks");
		e.createdAt = rs.getString("created_at");
		e.origin = rs.getString("origin") == null ? "seed" : rs.getString("origin");
		e.org = rs.getString("org");
		e.srcThenLabel = rs.getString("src_then_label");
		e.srcNowLabel = rs.getString("src_now_label");
		return e;
	}

	public static List<LedgerEntry> all() {
		return Db.rows("select * from ledger order by case when lower(status)='verified' then 0 else 1 end, id asc",
				LedgerStore::map);
	}

	public static List<LedgerEntry> byStatus(String status) {
		return Db.rows("select * from ledger where lower(status)=lower(?) order by id asc", rs -> map(rs), status);
	}

	public static LedgerEntry byId(long id) {
		return Db.one("select * from ledger where id=?", rs -> map(rs), id);
	}

	public static long insert(LedgerEntry e) {
		return Db.ins("insert into ledger(ref,person,office,then_quote,then_date,now_quote,now_date,context,src_then,src_now,status,rechecks,created_at,created_dt,origin,org,src_then_label,src_now_label)"
				+ " values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", e.ref, e.person, e.office, e.thenQuote, e.thenDate,
				e.nowQuote, e.nowDate, e.context, e.srcThen, e.srcNow, e.status, e.rechecks, e.createdAt,
				Db.ts(e.createdAt), e.origin == null ? "seed" : e.origin, e.org, e.srcThenLabel, e.srcNowLabel);
	}

	public static void addRecheck(long id) {
		Db.upd("update ledger set rechecks=rechecks+1 where id=? and rechecks < 500", id);
	}

	public static void removeRecheck(long id) {
		Db.upd("update ledger set rechecks=rechecks-1 where id=? and rechecks > 0", id);
	}

	public static void setStatus(long id, String status) {
		Db.upd("update ledger set status=? where id=?", status, id);
	}

	public static int count() {
		return (int) Db.count("ledger");
	}

	public static void wipe() {
		Db.exec("delete from ledger");
	}
}
