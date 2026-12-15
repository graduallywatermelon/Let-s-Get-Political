package lgp.io;

import java.io.*;
import java.util.*;

public class Env {

	private static Map<String, String> vals = new HashMap<String, String>();

	public static void load(String path) {
		vals.put("DB_HOST", "localhost");
		vals.put("DB_PORT", "3306");
		vals.put("DB_NAME", "lgp_web");
		vals.put("DB_USER", "root");
		vals.put("DB_PASS", "");
		vals.put("SQL_DIR", "sql_web");
		vals.put("SEED_FILE", "seed/web.json");
		vals.put("API_PORT", "8080");
		vals.put("API_THREADS_MAX", "16");
		vals.put("API_LOG", "1");
		vals.put("ALLOW_ORIGIN", "");
		vals.put("MAX_BODY_BYTES", "65536");
		vals.put("DB_POOL", "8");
		vals.put("DB_POOL_WAIT_MS", "5000");
		vals.put("SESSION_DAYS", "30");
		vals.put("MAX_REPORTS_PER_HOUR", "6");
		vals.put("MAX_SUBS_PER_HOUR", "20");
		vals.put("BILL_OPEN_MINUTES", "2880");
		vals.put("MAX_COMMENT", "600");
		vals.put("SECONDERS_NEEDED", "3");
		vals.put("MIN_CONTEXT", "40");
		vals.put("RESET", "0");

		File f = new File(path);
		if (!f.exists()) {
			System.out.println("no " + path + " in this folder, using built in defaults"
					+ " (copy .env.example to .env and put your mysql password in it)");
			return;
		}
		int read = 0;
		try (BufferedReader br = new BufferedReader(new FileReader(f))) {
			String line = br.readLine();
			while (line != null) {
				line = line.trim();
				if (!line.isEmpty() && !line.startsWith("#")) {
					int eq = line.indexOf('=');
					if (eq > 0) {
						String k = line.substring(0, eq).trim().toUpperCase();
						String v = line.substring(eq + 1).trim();
						if (v.length() > 1 && v.startsWith("\"") && v.endsWith("\"")) {
							v = v.substring(1, v.length() - 1);
						}
						String os = System.getenv(k);
						if (os != null && !os.isEmpty()) {
							v = os;
						}
						vals.put(k, v);
						read++;
					}
				}
				line = br.readLine();
			}
			System.out.println("picked up " + read + " setting(s) from " + path);
		} catch (IOException e) {
			System.out.println("could not read " + path + " : " + e.getMessage() + ", using defaults");
		}
	}

	// a real environment variable always wins, so the same jar runs from a .env on a laptop
	// and from the platform's settings in a container
	private static String lookup(String key) {
		String os = System.getenv(key.toUpperCase());
		if (os != null && !os.isEmpty()) {
			return os;
		}
		return vals.get(key.toUpperCase());
	}

	public static String get(String key) {
		String v = lookup(key);
		return v == null ? "" : v;
	}

	public static String get(String key, String def) {
		String v = lookup(key);
		if (v == null || v.isBlank()) {
			return def;
		}
		return v;
	}

	public static int getInt(String key, int def) {
		String v = get(key).trim();
		if (v.isEmpty()) {
			return def;
		}
		try {
			return Integer.parseInt(v);
		} catch (NumberFormatException e) {
			System.out.println(key + " in .env is not a number, using " + def);
			return def;
		}
	}

	public static boolean resetOn() {
		return "1".equals(get("RESET").trim());
	}

	public static String where() {
		return get("DB_USER") + "@" + get("DB_HOST") + ":" + get("DB_PORT") + "/" + get("DB_NAME");
	}
}
