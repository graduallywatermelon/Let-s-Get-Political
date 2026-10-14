package lgp.db;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.List;

class Pool {

	private final ArrayDeque<Connection> idle = new ArrayDeque<Connection>();
	private final List<Connection> live = new ArrayList<Connection>();
	private final String url;
	private final String user;
	private final String pass;
	private final int max;
	private final long waitMs;

	Pool(String url, String user, String pass, int max, long waitMs) {
		this.url = url;
		this.user = user;
		this.pass = pass;
		this.max = Math.max(1, max);
		this.waitMs = waitMs;
	}

	synchronized Connection borrow() throws SQLException {
		long until = System.currentTimeMillis() + waitMs;
		while (true) {
			Connection c = idle.pollLast();
			if (c != null) {
				if (usable(c)) {
					return c;
				}
				forget(c);
				continue;
			}
			if (live.size() < max) {
				Connection fresh = open();
				live.add(fresh);
				return fresh;
			}
			long left = until - System.currentTimeMillis();
			if (left <= 0) {
				throw new SQLException("no free mysql connection after " + waitMs
						+ "ms (pool of " + max + " busy). raise DB_POOL in .env or look for a leak");
			}
			try {
				wait(left);
			} catch (InterruptedException e) {
				Thread.currentThread().interrupt();
				throw new SQLException("interrupted while waiting for a connection", e);
			}
		}
	}

	synchronized void giveBack(Connection c) {
		if (c == null) {
			return;
		}
		if (!usable(c)) {
			forget(c);
			notifyAll();
			return;
		}
		try {
			if (c.getAutoCommit()) {
				c.setAutoCommit(true);
			}
		} catch (SQLException e) {
			forget(c);
			notifyAll();
			return;
		}
		idle.addLast(c);
		notifyAll();
	}

	private Connection open() throws SQLException {
		Connection c = DriverManager.getConnection(url, user, pass);
		c.setAutoCommit(true);
		// mysql defaults to REPEATABLE-READ, where "delete my old vote then insert the new one" locks the
		// gap around it and two citizens voting on the same bill deadlock. READ-COMMITTED only locks the
		// one row each citizen owns.
		c.setTransactionIsolation(Connection.TRANSACTION_READ_COMMITTED);
		return c;
	}

	private boolean usable(Connection c) {
		try {
			return !c.isClosed() && c.isValid(2);
		} catch (SQLException e) {
			return false;
		}
	}

	private void forget(Connection c) {
		live.remove(c);
		try {
			c.close();
		} catch (SQLException ignored) {

		}
	}

	synchronized void close() {
		for (Connection c : new ArrayList<Connection>(live)) {
			forget(c);
		}
		idle.clear();
	}

	synchronized int size() {
		return live.size();
	}

	synchronized int free() {
		return idle.size();
	}
}
