package lgp.db;

import java.sql.ResultSet;
import java.util.*;
import lgp.model.User;

public class UserStore {

	private static User map(ResultSet rs) throws java.sql.SQLException {
		User u = new User();
		u.id = rs.getLong("id");
		u.username = rs.getString("username");
		u.displayName = rs.getString("display_name");
		u.standing = rs.getString("standing");
		u.joinedAt = rs.getString("joined_at");
		u.admin = rs.getInt("is_admin") == 1;
		return u;
	}

	public static User byName(String username) {
		return Db.one("select * from users where lower(username)=lower(?)", rs -> map(rs), username);
	}

	public static User byId(long id) {
		return Db.one("select * from users where id=?", rs -> map(rs), id);
	}

	public static String nameOf(long id) {
		User u = byId(id);
		return u == null ? "citizen " + id : u.displayName;
	}

	public static List<User> all() {
		return Db.rows("select * from users order by id asc", UserStore::map);
	}

	public static long insert(String username, String displayName, String standing, String when, boolean admin) {
		return Db.ins("insert into users(username,display_name,standing,joined_at,joined_dt,is_admin) values(?,?,?,?,?,?)",
				username, displayName, standing, when, Db.ts(when), admin);
	}

	public static void setStanding(long id, String standing) {
		Db.upd("update users set standing=? where id=?", standing, id);
	}

	public static int count() {
		return (int) Db.count("users");
	}

	public static void wipe() {
		Db.exec("delete from users");
	}
}
