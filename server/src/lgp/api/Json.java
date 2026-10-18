package lgp.api;

import java.util.*;

public final class Json {

	private Json() {
	}

	public static String write(Object v) {
		StringBuilder sb = new StringBuilder(256);
		out(sb, v);
		return sb.toString();
	}

	private static void out(StringBuilder sb, Object v) {
		if (v == null) {
			sb.append("null");
		} else if (v instanceof Map) {
			obj(sb, (Map<?, ?>) v);
		} else if (v instanceof Collection) {
			arr(sb, (Collection<?>) v);
		} else if (v instanceof Object[]) {
			arr(sb, Arrays.asList((Object[]) v));
		} else if (v instanceof Boolean || v instanceof Number) {
			sb.append(v.toString());
		} else {
			str(sb, String.valueOf(v));
		}
	}

	private static void obj(StringBuilder sb, Map<?, ?> m) {
		sb.append('{');
		boolean first = true;
		for (Map.Entry<?, ?> e : m.entrySet()) {
			if (!first) {
				sb.append(',');
			}
			first = false;
			str(sb, String.valueOf(e.getKey()));
			sb.append(':');
			out(sb, e.getValue());
		}
		sb.append('}');
	}

	private static void arr(StringBuilder sb, Collection<?> c) {
		sb.append('[');
		boolean first = true;
		for (Object o : c) {
			if (!first) {
				sb.append(',');
			}
			first = false;
			out(sb, o);
		}
		sb.append(']');
	}

	private static void str(StringBuilder sb, String s) {
		sb.append('"');
		for (int i = 0; i < s.length(); i++) {
			char c = s.charAt(i);
			switch (c) {
			case '"':
				sb.append("\\\"");
				break;
			case '\\':
				sb.append("\\\\");
				break;
			case '\n':
				sb.append("\\n");
				break;
			case '\r':
				sb.append("\\r");
			break;
			case '\t':
				sb.append("\\t");
				break;
			case '\b':
				sb.append("\\b");
				break;
			case '\f':
				sb.append("\\f");
				break;
			default:
				if (c < 0x20 || (c >= 0x2020 && c <= 0x2027) || c == 0x2028 || c == 0x2029) {
					sb.append(String.format("\\u%04x", (int) c));
				} else {
					sb.append(c);
				}
			}
		}
		sb.append('"');
	}

	public static Object read(String text) {
		if (text == null || text.trim().isEmpty()) {
			return new LinkedHashMap<String, Object>();
		}
		R r = new R(text);
		r.ws();
		Object v = r.value();
		r.ws();
		if (!r.done()) {
			throw new IllegalArgumentException("unexpected text after the json at char " + r.i);
		}
		return v;
	}

	// a json array on its own, used for the wiretap columns that hold a list rather than a record
	@SuppressWarnings("unchecked")
	public static List<Object> readList(String text) {
		Object v = read(text);
		return v instanceof List ? (List<Object>) v : new ArrayList<Object>();
	}

	@SuppressWarnings("unchecked")
	public static Map<String, Object> readObject(String text) {
		Object v = read(text);
		if (!(v instanceof Map)) {
			throw new IllegalArgumentException("expected a json object, got " + (v == null ? "null" : v.getClass().getSimpleName()));
		}
		return (Map<String, Object>) v;
	}

	private static final class R {
		private final String s;
		private int i;

		R(String s) {
			this.s = s;
		}

		boolean done() {
			return i >= s.length();
		}

		void ws() {
			while (i < s.length() && Character.isWhitespace(s.charAt(i))) {
				i++;
			}
		}

		Object value() {
			if (done()) {
				throw new IllegalArgumentException("json ended too early");
			}
			char c = s.charAt(i);
			if (c == '{') {
				return obj();
			}
			if (c == '[') {
				return arr();
			}
			if (c == '"') {
				return string();
			}
			if (s.startsWith("true", i)) {
				i += 4;
				return Boolean.TRUE;
			}
			if (s.startsWith("false", i)) {
				i += 5;
				return Boolean.FALSE;
			}
			if (s.startsWith("null", i)) {
				i += 4;
				return null;
			}
			return number();
		}

		Map<String, Object> obj() {
			Map<String, Object> m = new LinkedHashMap<String, Object>();
			expect('{');
			ws();
			if (peek() == '}') {
				i++;
				return m;
			}
			while (true) {
				ws();
				if (peek() != '"') {
					throw new IllegalArgumentException("expected a quoted key at char " + i);
				}
				String k = string();
				ws();
				expect(':');
				ws();
				m.put(k, value());
				ws();
				char c = peek();
				if (c == ',') {
					i++;
					continue;
				}
				if (c == '}') {
					i++;
					return m;
				}
				throw new IllegalArgumentException("expected , or } at char " + i);
			}
		}

		List<Object> arr() {
			List<Object> l = new ArrayList<Object>();
			expect('[');
			ws();
			if (peek() == ']') {
				i++;
				return l;
			}
			while (true) {
				ws();
				l.add(value());
				ws();
				char c = peek();
				if (c == ',') {
					i++;
					continue;
				}
				if (c == ']') {
					i++;
					return l;
				}
				throw new IllegalArgumentException("expected , or ] at char " + i);
			}
		}

		String string() {
			expect('"');
			StringBuilder sb = new StringBuilder();
			while (true) {
				if (done()) {
					throw new IllegalArgumentException("unterminated string");
				}
				char c = s.charAt(i++);
				if (c == '"') {
					return sb.toString();
				}
				if (c != '\\') {
					sb.append(c);
					continue;
				}
				char e = s.charAt(i++);
				switch (e) {
				case 'n':
					sb.append('\n');
					break;
				case 'r':
					sb.append('\r');
					break;
				case 't':
					sb.append('\t');
					break;
				case 'b':
					sb.append('\b');
					break;
				case 'f':
					sb.append('\f');
					break;
				case '/':
					sb.append('/');
					break;
				case '\\':
					sb.append('\\');
					break;
				case '"':
					sb.append('"');
					break;
				case 'u':
					sb.append((char) Integer.parseInt(s.substring(i, i + 4), 16));
					i += 4;
					break;
				default:
					throw new IllegalArgumentException("bad escape \\" + e);
				}
			}
		}

		Object number() {
			int from = i;
			while (i < s.length() && "-+0123456789.eE".indexOf(s.charAt(i)) >= 0) {
				i++;
			}
			String t = s.substring(from, i);
			if (t.isEmpty()) {
				throw new IllegalArgumentException("not a value at char " + from);
			}
			try {
				if (t.indexOf('.') < 0 && t.indexOf('e') < 0 && t.indexOf('E') < 0) {
					return Long.valueOf(t);
				}
				return Double.valueOf(t);
			}
			catch (NumberFormatException e) {
				throw new IllegalArgumentException("not a number: " + t);
			}
		}

		char peek() {
			if (done()) {
				throw new IllegalArgumentException("json ended too early");
			}
			return s.charAt(i);
		}

		void expect(char c) {
			if (done() || s.charAt(i) != c) {
				throw new IllegalArgumentException("expected '" + c + "' at char " + i);
			}
			i++;
		}
	}

	public static Map<String, Object> map(Object... kv) {
		Map<String, Object> m = new LinkedHashMap<String, Object>();
		for (int i = 0; i + 1 < kv.length; i += 2) {
			m.put(String.valueOf(kv[i]), kv[i + 1]);
		}
		return m;
	}

	public static List<Object> list(Object... v) {
		return new ArrayList<Object>(Arrays.asList(v));
	}
}
