package lgp.ui;

import java.io.FileDescriptor;
import java.io.FileOutputStream;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.util.*;

public class Cli {

	public static int W = 100;

	private static Scanner sc = new Scanner(System.in, StandardCharsets.UTF_8);
	private static final Object PRINT_LOCK = new Object();

	public static void setup() {
		String cols = System.getenv("COLUMNS");
		if (cols != null && cols.matches("\\d+")) {
			W = Integer.parseInt(cols);
		}
		if (W < 60) {
			W = 60;
		}
		try {
			System.setOut(new PrintStream(new FileOutputStream(FileDescriptor.out), true,
					StandardCharsets.UTF_8));
		} catch (Exception e) {
			System.out.println("could not force utf-8 on stdout, odd characters may look wrong");
		}
	}

	public static void clear() {
		System.out.print("\033[H\033[2J");
		System.out.flush();
	}

	public static void rule(char ch, int n) {
		int use = Math.min(n, W);
		char[] arr = new char[use];
		Arrays.fill(arr, ch);
		System.out.println(new String(arr));
	}

	public static void head(String title) {
		System.out.println();
		System.out.println(title);
		System.out.println();
	}

	public static void menu(String... options) {
		System.out.println();
		for (String o : options) {
			if (o != null) {
				System.out.println("   " + o);
			}
		}
	}

	public static void say(String s) {
		synchronized (PRINT_LOCK) {
			System.out.println(s);
		}
	}

	public static void good(String s) {
		System.out.println("  ok  " + s);
	}

	public static void bad(String s) {
		System.out.println("  !!  " + s);
	}

	public static void warn(String s) {
		System.out.println("  ~~  " + s);
	}

	public static String ask(String prompt) {
		synchronized (PRINT_LOCK) {
			System.out.print(prompt);
			System.out.flush();
		}
		try {
			return sc.nextLine().trim();
		} catch (NoSuchElementException e) {
			System.out.println();
			System.out.println("no more input, going back");
			return "0";
		}
	}

	public static int choice(String prompt, int max) {
		int tries = 0;
		while (true) {
			String s = ask(prompt);
			if (s.isEmpty()) {
				continue;
			}
			if (s.equalsIgnoreCase("q") || s.equalsIgnoreCase("back") || s.equalsIgnoreCase("esc")) {
				return 0;
			}
			try {
				int n = Integer.parseInt(s);
				if (n >= 0 && n <= max) {
					return n;
				}
				bad(n + " is not on this menu. 0 goes back");
			} catch (NumberFormatException e) {
				bad("'" + s + "' is not a number. 0 goes back, q also goes back");
			}
			tries++;
			if (tries == 4) {
				warn("stuck? the numbers are the ones listed above, or type 0 to go back");
			}
		}
	}

	public static long pickId(String prompt) {
		String s = ask(prompt);
		if (s.isBlank() || s.equals("0") || s.equalsIgnoreCase("q")) {
			return 0;
		}
		try {
			return Long.parseLong(s.trim());
		} catch (NumberFormatException e) {
			bad("that is not a number");
			return 0;
		}
	}

	public static String notBlank(String prompt) {
		while (true) {
			String s = ask(prompt);
			if (!s.isBlank()) {
				return s;
			}
			bad("this cannot be empty");
		}
	}

	public static String askBlock(String prompt, String endWord) {
		say(prompt);
		warn("type " + endWord + " on its own line when finished (max 60 lines)");
		StringBuilder sb = new StringBuilder();
		int lines = 0;
		while (lines < 60) {
			String s = ask("  | ");
			if (s.equalsIgnoreCase(endWord)) {
				break;
			}
			sb.append(s).append(" ");
			lines++;
		}
		if (lines >= 60) {
			warn("stopped at 60 lines");
		}
		return sb.toString().trim();
	}

	public static String cut(String s, int n) {
		if (s == null) {
			return "";
		}
		if (n < 2) {
			return "";
		}
		if (s.length() <= n) {
			return s;
		}
		return s.substring(0, n - 1) + "-";
	}

	public static String padR(String s, int w) {
		s = s == null ? "" : s;
		if (s.length() >= w) {
			return s;
		}
		StringBuilder sb = new StringBuilder(s);
		while (sb.length() < w) {
			sb.append(' ');
		}
		return sb.toString();
	}

	public static String padL(String s, int w) {
		s = s == null ? "" : s;
		StringBuilder sb = new StringBuilder();
		while (sb.length() < w - s.length()) {
			sb.append(' ');
		}
		sb.append(s);
		return sb.toString();
	}

	public static List<String> wrap(String text, int width) {
		List<String> out = new ArrayList<String>();
		int w = Math.min(width, W - 2);
		if (text == null || text.isBlank()) {
			out.add("");
			return out;
		}
		String[] words = text.split("\\s+");
		StringBuilder line = new StringBuilder();
		for (String word : words) {
			if (line.length() + word.length() + 1 > w) {
				out.add(line.toString());
				line.setLength(0);
			}
			if (line.length() > 0) {
				line.append(' ');
			}
			line.append(word);
		}
		if (line.length() > 0) {
			out.add(line.toString());
		}
		return out;
	}

	public static void block(String label, String text) {
		System.out.println(" " + label);
		for (String s : wrap(text, 74)) {
			System.out.println("   " + s);
		}
	}

	public static void pager(List<String> lines) {
		int per = 16;
		int i = 0;
		while (i < lines.size()) {
			int stop = Math.min(i + per, lines.size());
			for (int j = i; j < stop; j++) {
				System.out.println(lines.get(j));
			}
			i = stop;
			if (i < lines.size()) {
				String s = ask("  .. ENTER for the next page, q to stop : ");
				if (s.equalsIgnoreCase("q")) {
					return;
				}
			}
		}
	}

	public static void pause() {
		ask("  [ENTER] ");
	}

	public static <T> List<T> gtrim(List<T> l, int n) {
		List<T> out = new ArrayList<T>();
		for (int i = 0; i < l.size() && i < n; i++) {
			out.add(l.get(i));
		}
		return out;
	}

	public static String bar(double pct, int width) {
		int use = Math.min(width, W - 12);
		int filled = (int) Math.round(pct / 100.0 * use);
		if (filled > use) {
			filled = use;
		}
		StringBuilder sb = new StringBuilder();
		for (int i = 0; i < use; i++) {
			sb.append(i < filled ? '#' : '.');
		}
		return sb.toString();
	}
}
