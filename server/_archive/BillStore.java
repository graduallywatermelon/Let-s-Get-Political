package lgp.db;

import java.sql.ResultSet;
import java.util.*;
import lgp.model.Bill;
import lgp.model.Clause;

public class BillStore {

	private static Bill mapBill(ResultSet rs) throws java.sql.SQLException {
		Bill b = new Bill();
		b.id = rs.getLong("id");
		b.ref = rs.getString("ref");
		b.title = rs.getString("title");
		b.issuer = nz(rs.getString("issuer"));
		b.stage = nz(rs.getString("stage"));
		b.sponsor = nz(rs.getString("sponsor"));
		b.deadline = nz(rs.getString("deadline"));
		b.summary = nz(rs.getString("summary"));
		b.original = nz(rs.getString("original"));
		b.status = nz(rs.getString("status"));
		b.tabledAt = nz(rs.getString("tabled_at"));
		b.closesAt = rs.getLong("closes_at");
		b.cosignatures = rs.getInt("cosignatures");
		b.origin = nz(rs.getString("origin"));
		return b;
	}

	private static String nz(String s) {
		return s == null ? "" : s;
	}

	public static List<Bill> all() {
		return Db.rows("select * from bills order by status desc, closes_at asc", rs -> mapBill(rs));
	}

	public static List<Bill> openOnes() {
		return Db.rows("select * from bills where status='OPEN' order by closes_at asc", rs -> mapBill(rs));
	}

	public static List<Bill> dueOpen(long nowMs) {
		return Db.rows("select * from bills where status='OPEN' and closes_at > 0 and closes_at <= ?",
				rs -> mapBill(rs), nowMs);
	}

	public static List<String> issuers() {
		List<String> out = new ArrayList<String>();
		for (Bill b : all()) {
			if (!out.contains(b.issuer)) {
				out.add(b.issuer);
			}
		}
		return out;
	}

	public static Bill byId(long id) {
		Bill b = Db.one("select * from bills where id=?", rs -> mapBill(rs), id);
		if (b != null) {
			b.clauses = clauses(id);
		}
		return b;
	}

	public static Bill byRef(String ref) {
		Bill b = Db.one("select * from bills where ref=?", rs -> mapBill(rs), ref);
		if (b != null) {
			b.clauses = clauses(b.id);
		}
		return b;
	}

	public static long insert(Bill b) {
		return Db.tx(() -> {
			long id = Db.ins("insert into bills(ref,title,issuer,stage,sponsor,deadline,summary,original,status,tabled_at,tabled_dt,closes_at,cosignatures,origin)"
					+ " values(?,?,?,?,?,?,?,?,?,?,?,?,?,?)", b.ref, b.title, b.issuer, b.stage, b.sponsor, b.deadline,
					b.summary, b.original, b.status, b.tabledAt, Db.ts(b.tabledAt), b.closesAt, b.cosignatures,
					b.origin == null ? "seed" : b.origin);
			for (Clause c : b.clauses) {
				insertClause(id, c);
			}
			return id;
		});
	}

	public static void touchCosign(long id) {
		cosign(id);
	}

	public static void insertClause(long billId, Clause c) {
		Db.ins("insert into clauses(bill_id,clause_no,heading,text) values(?,?,?,?)", billId, c.no, c.heading,
				c.text);
	}

	public static List<Clause> clauses(long billId) {
		return Db.rows("select * from clauses where bill_id=? order by clause_no asc", rs -> {
			Clause c = new Clause(rs.getInt("clause_no"), nz(rs.getString("heading")), nz(rs.getString("text")));
			c.billId = rs.getLong("bill_id");
			return c;
		}, billId);
	}

	public static void setStatus(long id, String status) {
		Db.upd("update bills set status=? where id=?", status, id);
	}

	public static void cosign(long id) {
		Db.upd("update bills set cosignatures=cosignatures+1 where id=?", id);
	}

	public static int count() {
		return (int) Db.count("bills");
	}

	public static void wipe() {
		Db.exec("delete from clauses");
		Db.exec("delete from bills");
	}
}
