package lgp.db;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.sql.SQLException;
import java.util.*;

public class Migrator {

	private static final Set<String> HARMLESS = new HashSet<String>(
			Arrays.asList("1050", "1060", "1061", "1091", "1826"));

	public static int migrate(String dir) {
		ensureHistory();
		Set<String> done = applied();
		List<Path> files = findSql(dir);
		int ran = 0;
		for (Path p : files) {
			String version = versionOf(p.getFileName().toString());
			if (done.contains(version)) {
				continue;
			}
			String body = read(p);
			int statements = 0;
			int skipped = 0;
			for (String sql : split(body)) {
				try {
					Db.exec(sql);
					statements++;
				} catch (RuntimeException e) {
					if (isHarmless(e)) {
						skipped++;
					} else {
						throw new IllegalStateException(
								"migration " + version + " failed on: " + crop(sql, 160) + "\n  " + e.getMessage(), e);
					}
				}
			}
			Db.upd("insert into schema_history(version, name, statements, skipped) values(?,?,?,?)", version,
					p.getFileName().toString(), statements, skipped);
			System.out.println("migrated " + p.getFileName() + " (" + statements + " statement(s)"
					+ (skipped > 0 ? ", " + skipped + " already in place" : "") + ")");
			ran++;
		}
		if (ran == 0) {
			System.out.println("schema is up to date (" + done.size() + " migration(s) applied)");
		}
		return ran;
	}

	private static void ensureHistory() {
		Db.exec("create table if not exists schema_history ("
				+ "version varchar(32) primary key, name varchar(190), applied_at datetime(3) default current_timestamp(3),"
				+ "statements int default 0, skipped int default 0) engine=innodb default charset=utf8mb4");
	}

	private static Set<String> applied() {
		Set<String> out = new TreeSet<String>();
		for (String v : Db.rows("select version from schema_history", rs -> rs.getString(1))) {
			out.add(v);
		}
		return out;
	}

	private static List<Path> findSql(String dir) {
		File folder = new File(dir);
		if (!folder.isDirectory()) {
			folder = new File("sql");
		}
		List<Path> out = new ArrayList<Path>();
		File[] kids = folder.listFiles();
		if (kids == null) {
			System.out.println("no sql folder at " + folder.getAbsolutePath() + ", skipping migrations");
			return out;
		}
		for (File f : kids) {
			String n = f.getName();
			if (n.startsWith("V") && n.endsWith(".sql")) {
				out.add(f.toPath());
			}
		}
		out.sort(Comparator.comparing(p -> versionOf(p.getFileName().toString())));
		return out;
	}

	private static String versionOf(String fileName) {
		int cut = fileName.indexOf("__");
		return cut > 0 ? fileName.substring(1, cut) : fileName.replace(".sql", "");
	}

	private static String read(Path p) {
		try {
			return new String(Files.readAllBytes(p), StandardCharsets.UTF_8);
		} catch (IOException e) {
			throw new IllegalStateException("could not read migration " + p, e);
		}
	}

	static List<String> split(String body) {
		StringBuilder clean = new StringBuilder();
		for (String line : body.split("\r?\n")) {
			String t = line.trim();
			if (t.isEmpty() || t.startsWith("--")) {
				continue;
			}
			clean.append(line).append('\n');
		}
		List<String> out = new ArrayList<String>();
		for (String chunk : clean.toString().split(";")) {
			String sql = chunk.trim();
			if (!sql.isEmpty()) {
				out.add(sql);
			}
		}
		return out;
	}

	private static boolean isHarmless(Throwable e) {
		for (Throwable t = e; t != null; t = t.getCause()) {
			if (t instanceof SQLException) {
				String code = String.valueOf(((SQLException) t).getErrorCode());
				if (HARMLESS.contains(code)) {
					return true;
				}
			}
			String m = t.getMessage();
			if (m != null && (m.contains("already exists") || m.contains("Duplicate column")
					|| m.contains("Duplicate key name") || m.contains("Can't DROP"))) {
				return true;
			}
			if (t.getCause() == t) {
				break;
			}
		}
		return false;
	}

	private static String crop(String s, int n) {
		return s.length() <= n ? s : s.substring(0, n) + "...";
	}
}
