package lgp.db;

import java.sql.*;
import java.util.*;
import lgp.io.Env;

public class Db {

	public interface RowMapper<T> {
		T map(ResultSet rs) throws SQLException;
	}

	public interface Tx<T> {
		T run() throws SQLException;
	}

	private static Pool pool;
	private static final ThreadLocal<Connection> TX = new ThreadLocal<Connection>();

	public static synchronized void connect() {
		if (pool != null) {
			return;
		}
		// DB_SSL=off for a local mysql, DB_SSL=required for anything managed
		String mode = Env.get("DB_SSL", "off").trim().toLowerCase();
		String tls = mode.isEmpty() || mode.equals("off") || mode.equals("false") ? "useSSL=false"
				: "sslMode=" + (mode.equals("required") ? "REQUIRED" : "VERIFY_CA");
		String url = "jdbc:mysql://" + Env.get("DB_HOST", "localhost") + ":" + Env.get("DB_PORT", "3306") + "/"
				+ Env.get("DB_NAME", "lgp_web") + "?" + tls + "&allowPublicKeyRetrieval=true&characterEncoding=UTF-8"
				+ "&connectTimeout=8000&socketTimeout=30000";
		try {
			Class.forName("com.mysql.cj.jdbc.Driver");
		} catch (ClassNotFoundException e) {
			throw new IllegalStateException("mysql driver class not found. is the mysql-connector jar still in lib ?", e);
		}
		pool = new Pool(url, Env.get("DB_USER", "root"), Env.get("DB_PASS"), Env.getInt("DB_POOL", 8),
				Env.getInt("DB_POOL_WAIT_MS", 5000));

		try {
			pool.giveBack(pool.borrow());
		} catch (SQLException e) {
			pool.close();
			pool = null;
			throw new DbDown("could not get a mysql connection: " + e.getMessage()
					+ ". check DB_USER / DB_PASS in .env and that the MySQL service is running", e);
		}
	}

	public static boolean up() {
		return pool != null;
	}

	public static synchronized void close() {
		if (pool != null) {
			pool.close();
			pool = null;
		}
	}

	public static String poolLine() {
		if (pool == null) {
			return "closed";
		}
		return pool.free() + " free of " + pool.size() + " (max " + Env.getInt("DB_POOL", 8) + ")";
	}

	public static <T> T tx(Tx<T> body) {
		if (TX.get() != null) {
			try {
				return body.run();
			} catch (SQLException e) {
				throw new DbDown("the transaction failed: " + e.getMessage(), e);
			}
		}
		Connection c = borrow();
		try {
			c.setAutoCommit(false);
			TX.set(c);
			T out = body.run();
			c.commit();
			return out;
		} catch (SQLException e) {
			try {
				c.rollback();
			} catch (SQLException ignored) {

			}
			throw new DbDown("the transaction was rolled back: " + e.getMessage(), e);
		} catch (RuntimeException e) {
			try {
				c.rollback();
			} catch (SQLException ignored) {

			}
			throw e;
		} finally {
			TX.remove();
			try {
				c.setAutoCommit(true);
			} catch (SQLException ignored) {

			}
			giveBack(c);
		}
	}

	public static void exec(String sql) {
		Connection c = take();
		try (Statement st = c.createStatement()) {
			st.execute(sql);
		} catch (SQLException e) {
			throw new DbDown("sql blew up: " + sql + " (" + e.getMessage() + ")", e);
		} finally {
			release(c);
		}
	}

	public static <T> List<T> rows(String sql, RowMapper<T> mapper, Object... args) {
		List<T> out = new ArrayList<T>();
		Connection c = take();
		try (PreparedStatement ps = c.prepareStatement(sql)) {
			bind(ps, args);
			try (ResultSet rs = ps.executeQuery()) {
				while (rs.next()) {
					out.add(mapper.map(rs));
				}
			}
		} catch (SQLException e) {
			throw new DbDown("query failed -> " + sql + " (" + e.getMessage() + ")", e);
		} finally {
			release(c);
		}
		return out;
	}

	public static <T> T one(String sql, RowMapper<T> mapper, Object... args) {
		List<T> found = rows(sql, mapper, args);
		return found.isEmpty() ? null : found.get(0);
	}

	public static int upd(String sql, Object... args) {
		Connection c = take();
		try (PreparedStatement ps = c.prepareStatement(sql)) {
			bind(ps, args);
			return ps.executeUpdate();
		} catch (SQLException e) {
			throw new DbDown("update failed -> " + sql + " (" + e.getMessage() + ")", e);
		} finally {
			release(c);
		}
	}

	public static long ins(String sql, Object... args) {
		Connection c = take();
		try (PreparedStatement ps = c.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)) {
			bind(ps, args);
			ps.executeUpdate();
			try (ResultSet rs = ps.getGeneratedKeys()) {
				if (rs.next()) {
					return rs.getLong(1);
				}
			}
		} catch (SQLException e) {
			throw new DbDown("insert failed -> " + sql + " (" + e.getMessage() + ")", e);
		} finally {
			release(c);
		}
		return -1;
	}

	public static long count(String table) {
		if (!table.matches("[a-z_]+")) {
			throw new IllegalArgumentException("refusing to count a table called '" + table + "'");
		}
		Long n = one("select count(*) from " + table, rs -> rs.getLong(1));
		return n == null ? 0 : n;
	}

	private static void bind(PreparedStatement ps, Object... args) throws SQLException {
		for (int i = 0; i < args.length; i++) {
			Object a = args[i];
			if (a == null) {
				ps.setNull(i + 1, Types.VARCHAR);
			} else if (a instanceof Boolean) {
				ps.setInt(i + 1, ((Boolean) a) ? 1 : 0);
			} else if (a instanceof Timestamp) {
				ps.setTimestamp(i + 1, (Timestamp) a);
			} else if (a instanceof Number) {
				ps.setLong(i + 1, ((Number) a).longValue());
			} else {
				ps.setString(i + 1, String.valueOf(a));
			}
		}
	}

	private static Connection borrow() {
		if (pool == null) {
			throw new DbDown("mysql is not open. call Db.connect() first");
		}
		try {
			return pool.borrow();
		} catch (SQLException e) {
			throw new DbDown("could not get a mysql connection: " + e.getMessage()
					+ ". check DB_USER / DB_PASS in .env and that the MySQL service is running", e);
		}
	}

	private static void giveBack(Connection c) {
		if (pool != null) {
			pool.giveBack(c);
		}
	}

	private static Connection take() {
		Connection held = TX.get();
		return held != null ? held : borrow();
	}

	private static void release(Connection c) {
		if (c != TX.get()) {
			giveBack(c);
		}
	}

	public static class DbDown extends RuntimeException {
		public DbDown(String message) {
			super(message);
		}

		public DbDown(String message, Throwable cause) {
			super(message, cause);
		}
	}
}
