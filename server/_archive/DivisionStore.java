package lgp.db;

import java.sql.ResultSet;
import java.util.*;
import lgp.model.Amendment;
import lgp.model.Comment;
import lgp.model.Vote;

public class DivisionStore {

	private static Vote mapVote(ResultSet rs) throws java.sql.SQLException {
		Vote v = new Vote();
		v.id = rs.getLong("id");
		v.billId = rs.getLong("bill_id");
		v.userId = rs.getLong("user_id");
		v.choice = rs.getString("choice");
		v.castAt = rs.getString("cast_at");
		return v;
	}

	private static Comment mapComment(ResultSet rs) throws java.sql.SQLException {
		Comment c = new Comment();
		c.id = rs.getLong("id");
		c.targetType = rs.getString("target_type");
		c.targetId = rs.getLong("target_id");
		c.userId = rs.getLong("user_id");
		c.author = rs.getString("author");
		c.standing = rs.getString("standing");
		c.body = rs.getString("body");
		c.postedAt = rs.getString("posted_at");
		return c;
	}

	private static Amendment mapAmt(ResultSet rs) throws java.sql.SQLException {
		Amendment a = new Amendment();
		a.id = rs.getLong("id");
		a.billId = rs.getLong("bill_id");
		a.clauseNo = rs.getInt("clause_no");
		a.wording = rs.getString("wording");
		a.rationale = rs.getString("rationale");
		a.proposerId = rs.getLong("proposer_id");
		a.proposerName = rs.getString("proposer_name");
		a.status = rs.getString("status");
		a.createdAt = rs.getString("created_at");
		return a;
	}

	public static void castVote(long billId, long userId, String choice, String when) {
		Db.tx(() -> {
			Db.upd("delete from votes where bill_id=? and user_id=?", billId, userId);
			Db.ins("insert into votes(bill_id,user_id,choice,cast_at,cast_dt) values(?,?,?,?,?)", billId, userId, choice,
					when, Db.ts(when));
		});
	}

	public static void retractVote(long billId, long userId) {
		Db.upd("delete from votes where bill_id=? and user_id=?", billId, userId);
	}

	public static List<Vote> votesFor(long billId) {
		List<Vote> vs = Db.rows("select * from votes where bill_id=?", DivisionStore::mapVote, billId);
		for (Vote v : vs) {
			v.username = UserStore.nameOf(v.userId);
		}
		return vs;
	}

	public static Vote voteOf(long billId, long userId) {
		Vote v = Db.one("select * from votes where bill_id=? and user_id=?", rs -> mapVote(rs), billId, userId);
		if (v != null) {
			v.username = UserStore.nameOf(v.userId);
		}
		return v;
	}

	public static List<Vote> votesByUser(long userId) {
		List<Vote> vs = Db.rows("select * from votes where user_id=? order by cast_at desc", rs -> mapVote(rs),
				userId);
		for (Vote v : vs) {
			v.username = UserStore.nameOf(v.userId);
		}
		return vs;
	}

	public static long addComment(String type, long targetId, long userId, String author, String standing,
			String body, String when) {
		return Db.ins("insert into comments(target_type,target_id,user_id,author,standing,body,posted_at,posted_dt)"
				+ " values(?,?,?,?,?,?,?,?)", type, targetId, userId, author, standing, body, when, Db.ts(when));
	}

	public static List<Comment> comments(String type, long targetId) {
		return Db.rows("select * from comments where target_type=? and target_id=? order by id asc",
				DivisionStore::mapComment, type, targetId);
	}

	public static List<Comment> commentsByUser(long userId) {
		return Db.rows("select * from comments where user_id=? order by id desc", rs -> mapComment(rs), userId);
	}

	public static List<Comment> allComments() {
		return Db.rows("select * from comments order by id desc limit 40", rs -> mapComment(rs));
	}

	public static long addAmendment(long billId, int clauseNo, String wording, String rationale, long proposerId,
			String proposerName, String when) {
		return Db.ins(
				"insert into amendments(bill_id,clause_no,wording,rationale,proposer_id,proposer_name,status,created_at,created_dt)"
						+ " values(?,?,?,?,?,?,?,?,?)",
				billId, clauseNo, wording, rationale, proposerId, proposerName, "open for seconding", when, Db.ts(when));
	}

	public static List<Amendment> amendmentsFor(long billId) {
		List<Amendment> out = Db.rows("select * from amendments where bill_id=? order by id asc",
				DivisionStore::mapAmt, billId);
		for (Amendment a : out) {
			a.seconds = secondCount(a.id);
		}
		return out;
	}

	public static List<Amendment> allAmendments() {
		List<Amendment> out = Db.rows("select * from amendments order by id desc limit 30", rs -> mapAmt(rs));
		for (Amendment a : out) {
			a.seconds = secondCount(a.id);
		}
		return out;
	}

	public static List<Amendment> amendmentsByUser(long userId) {
		List<Amendment> out = Db.rows("select * from amendments where proposer_id=? order by id desc",
				rs -> mapAmt(rs), userId);
		for (Amendment a : out) {
			a.seconds = secondCount(a.id);
		}
		return out;
	}

	public static Amendment amendmentById(long id) {
		Amendment a = Db.one("select * from amendments where id=?", rs -> mapAmt(rs), id);
		if (a != null) {
			a.seconds = secondCount(a.id);
		}
		return a;
	}

	public static int secondCount(long amendmentId) {
		Long l = Db.one("select count(*) as c from amendment_seconds where amendment_id=?", rs -> rs.getLong("c"),
				amendmentId);
		return l == null ? 0 : l.intValue();
	}

	public static boolean hasSeconded(long amendmentId, long userId) {
		Long l = Db.one("select count(*) as c from amendment_seconds where amendment_id=? and user_id=?",
				rs -> rs.getLong("c"), amendmentId, userId);
		return l != null && l.longValue() > 0;
	}

	public static int second(long amendmentId, long userId) {
		return Db.tx(() -> {

			Db.ins("insert ignore into amendment_seconds(amendment_id,user_id) values(?,?)", amendmentId, userId);
			int n = secondCount(amendmentId);
			if (n >= 3) {
				Db.upd("update amendments set status='seconded - ready to vote' where id=?", amendmentId);
			}
			return n;
		});
	}

	public static int unsecond(long amendmentId, long userId) {
		return Db.tx(() -> {
			Db.upd("delete from amendment_seconds where amendment_id=? and user_id=?", amendmentId, userId);
			int n = secondCount(amendmentId);
			if (n < 3) {
				Db.upd("update amendments set status='open for seconding' where id=?", amendmentId);
			}
			return n;
		});
	}

	public static boolean alreadySeconder(long amendmentId, long userId) {
		return hasSeconded(amendmentId, userId);
	}

	public static List<Long> randomOpenBillIds() {
		List<Long> ids = new ArrayList<Long>();
		for (Long id : Db.rows("select id from bills where status='OPEN'", rs -> rs.getLong("id"))) {
			ids.add(id);
		}
		return ids;
	}

	public static void wipe() {
		Db.exec("delete from votes");
		Db.exec("delete from comments");
		Db.exec("delete from amendment_seconds");
		Db.exec("delete from amendments");
	}
}
