package lgp.api;

import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import lgp.db.Db;
import lgp.io.Env;

public class Signer {

	private static final SecureRandom RND = new SecureRandom();

	public final long id;
	public final String username;
	public final String name;
	public final String standing;
	public final boolean admin;

	private Signer(long id, String username, String name, String standing, boolean admin) {
		this.id = id;
		this.username = username;
		this.name = name;
		this.standing = standing;
		this.admin = admin;
	}

	// nobody has passwords on this site, so a seat is a random token in the sessions table
	private static String mint() {
		byte[] bytes = new byte[20];
		RND.nextBytes(bytes);
		StringBuilder sb = new StringBuilder(40);
		for (byte b : bytes) {
			sb.append(String.format("%02x", b));
		}
		return sb.toString();
	}

	private static boolean okAlias(String s) {
		if (s.length() < 3 || s.length() > 32) {
			return false;
		}
		for (int i = 0; i < s.length(); i++) {
			char c = s.charAt(i);
			if (!Character.isLetterOrDigit(c) && c != '.' && c != '_' && c != '-') {
				return false;
			}
		}
		return true;
	}

	public static Map<String, Object> take(String alias) {
		String want = alias == null ? "" : alias.trim();
		Signer me = null;
		if (okAlias(want)) {
			me = byUsername(want.toLowerCase());
		}
		if (me == null) {
			String username;
			do {
				username = "guest-" + Long.toString(Math.abs(RND.nextLong()), 36).substring(0, 8);
			} while (byUsername(username) != null);
			String display = want.isEmpty() ? "A citizen" : cut(want, 60);
			long id = Db.ins("insert into users(username,display_name,standing) values(?,?,?)", username, display,
					"Citizen of the web floor");
			me = byId(id);
		}
		String token = mint();
		Db.ins("insert into sessions(token,user_id) values(?,?)", token, me.id);
		return Json.map("token", token, "user", view(me), "note",
				"keep this in localStorage and send it as: Authorization: Bearer <token>");
	}

	public static Signer find(String token) {
		if (token == null || token.length() != 40) {
			return null;
		}
		Signer me = Db.one("select u.* from sessions s join users u on u.id = s.user_id"
				+ " where s.token=? and s.revoked_at is null", rs -> map(rs), token);
		if (me != null) {
			Db.upd("update sessions set last_seen = CURRENT_TIMESTAMP(3) where token=?", token);
		}
		return me;
	}

	public static int sweep() {
		int days = Env.getInt("SESSION_DAYS", 30);
		Timestamp since = Timestamp.from(Instant.now().minus(days, ChronoUnit.DAYS));
		return Db.upd("delete from sessions where last_seen < ?", since);
	}

	private static Signer byUsername(String username) {
		return Db.one("select * from users where username=?", rs -> map(rs), username);
	}

	private static Signer byId(long id) {
		return Db.one("select * from users where id=?", rs -> map(rs), id);
	}

	private static Signer map(java.sql.ResultSet rs) throws java.sql.SQLException {
		return new Signer(rs.getLong("id"), rs.getString("username"), rs.getString("display_name"),
				rs.getString("standing"), rs.getInt("is_admin") > 0);
	}

	public String debaterName() {
		return standing == null || standing.isBlank() ? name : name + " Â· " + standing;
	}

	private static Object view(Signer me) {
		return Json.map("id", String.valueOf(me.id), "username", me.username, "name", me.name, "standing", me.standing,
				"admin", me.admin);
	}

	private static String cut(String s, int max) {
		return s.length() <= max ? s : s.substring(0, max);
	}
}
