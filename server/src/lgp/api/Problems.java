package lgp.api;

public class Problems {

	// the field name lets the page underline the box the citizen got wrong
	public static class BadInput extends RuntimeException {
		public final String field;

		public BadInput(String field, String message) {
			super(message);
			this.field = field;
		}
	}

	public static class NotFound extends RuntimeException {
		public NotFound(String message) {
			super(message);
		}
	}

	public static class Conflict extends RuntimeException {
		public Conflict(String message) {
			super(message);
		}
	}

	public static class Closed extends RuntimeException {
		public Closed(String message) {
			super(message);
		}
	}

	public static class TooOften extends RuntimeException {
		public TooOften(String message) {
			super(message);
		}
	}

	public static class NoSeat extends RuntimeException {
		public NoSeat() {
			super("sign in first: POST /api/session {username, pass}, then send the token as Authorization: Bearer <token>");
		}
	}

	public static class BadCredentials extends RuntimeException {
		public BadCredentials() {
			super("That name and password do not match.");
		}
	}
}
