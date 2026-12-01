package lgp.api;

import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Map;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import lgp.db.Db;
import lgp.io.Env;

public class Accounts {

	private static final String ALGO = "pbkdf2:sha256:";
	private static final int ITERATIONS = 120000;
	private static final int BITS = 256;
	private static final SecureRandom RND = new SecureRandom();
	private static final String BOGUS = hash("a password nobody typed");

	public static Map<String, Object> signUp(Map<String, Object> body) {
		String username = lower(text(body, "username"));
		String pass = text(body, "pass");
		String name = cut(text(body, "name").trim(), 60);
		okUsername(username);
		okPassword(pass, username);
		if (Limiter.tooOften("signup:" + username, Env.getInt("MAX_SIGNUPS_PER_HOUR", 10))) {
			throw new Problems.TooOften("Too many accounts are being made under this name. Try again in an hour.");
		}
		if (Signer.byUsername(username) != null) {
			throw new Problems.Conflict("That name is already on the register.");
		}
		long id = Db.ins("insert into users(username,pass_hash,display_name,standing) values(?,?,?,?)", username,
				hash(pass), name.isEmpty() ? username : name, "Citizen of the web floor");
		return Signer.seat(Signer.byId(id));
	}

	public static Map<String, Object> signIn(Map<String, Object> body) {
		String username = lower(text(body, "username"));
		String pass = text(body, "pass");
		Signer me = Signer.byUsername(username);
		boolean good = matches(pass, me == null ? BOGUS : me.passHash);
		if (me == null || !good) {
			throw new Problems.BadCredentials();
		}
		return Signer.seat(me);
	}

	public static Map<String, Object> signOut(String token) {
		Db.upd("delete from sessions where token=?", token == null ? "" : token);
		return Json.map("signedOut", true);
	}

	static void okUsername(String s) {
		if (s.length() < 3 || s.length() > 32) {
			throw new Problems.BadInput("username", "Pick a name between 3 and 32 characters.");
		}
		for (int i = 0; i < s.length(); i++) {
			char c = s.charAt(i);
			if (!Character.isLetterOrDigit(c) && c != '.' && c != '_' && c != '-') {
				throw new Problems.BadInput("username", "Letters, numbers, dot, underscore and dash only.");
			}
		}
	}

	static void okPassword(String pass, String username) {
		if (pass.length() < 8) {
			throw new Problems.BadInput("pass", "Eight characters at least.");
		}
		if (pass.length() > 200) {
			throw new Problems.BadInput("pass", "That password is far too long.");
		}
		if (!username.isEmpty() && pass.toLowerCase().contains(username)) {
			throw new Problems.BadInput("pass", "Do not use your own name as the password.");
		}
		boolean letter = false;
		boolean digit = false;
		for (int i = 0; i < pass.length(); i++) {
			letter |= Character.isLetter(pass.charAt(i));
			digit |= Character.isDigit(pass.charAt(i));
		}
		if (!letter || !digit) {
			throw new Problems.BadInput("pass", "Use at least one letter and one number.");
		}
	}

	public static String hash(String pass) {
		byte[] salt = new byte[16];
		RND.nextBytes(salt);
		return ALGO + ITERATIONS + "$" + hex(salt) + "$" + hex(derive(pass, salt, ITERATIONS));
	}

	public static boolean matches(String pass, String stored) {
		if (pass == null || stored == null || stored.isEmpty()) {
			return false;
		}
		int cut1 = stored.indexOf('$');
		int cut2 = stored.indexOf('$', cut1 + 1);
		if (cut1 < 0 || cut2 < 0 || !stored.startsWith(ALGO)) {
			return false;
		}
		int rounds;
		try {
			rounds = Integer.parseInt(stored.substring(ALGO.length(), cut1));
		} catch (RuntimeException e) {
			return false;
		}
		try {
			byte[] salt = unhex(stored.substring(cut1 + 1, cut2));
			byte[] want = unhex(stored.substring(cut2 + 1));
			return MessageDigest.isEqual(want, derive(pass, salt, rounds));
		} catch (RuntimeException e) {
			return false;
		}
	}

	private static byte[] derive(String pass, byte[] salt, int rounds) {
		try {
			SecretKeyFactory factory = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256");
			return factory.generateSecret(new PBEKeySpec(pass.toCharArray(), salt, rounds, BITS)).getEncoded();
		} catch (Exception e) {
			throw new IllegalStateException("this jvm cannot derive a key: " + e, e);
		}
	}

	private static String hex(byte[] bytes) {
		StringBuilder sb = new StringBuilder(bytes.length * 2);
		for (byte b : bytes) {
			sb.append(String.format("%02x", b));
		}
		return sb.toString();
	}

	private static byte[] unhex(String s) {
		if (s.length() % 2 != 0) {
			throw new IllegalArgumentException("odd number of hex characters");
		}
		byte[] out = new byte[s.length() / 2];
		for (int i = 0; i < out.length; i++) {
			out[i] = (byte) Integer.parseInt(s.substring(i * 2, i * 2 + 2), 16);
		}
		return out;
	}

	private static String text(Map<String, Object> body, String key) {
		Object v = body == null ? null : body.get(key);
		return v == null ? "" : String.valueOf(v);
	}

	private static String lower(String s) {
		return s.trim().toLowerCase();
	}

	private static String cut(String s, int max) {
		return s.length() <= max ? s : s.substring(0, max);
	}
}
