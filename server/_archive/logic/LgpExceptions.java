package lgp.logic;

public class LgpExceptions {

	public static class LgpError extends RuntimeException {
		public LgpError(String m) {
			super(m);
		}

		public LgpError(String m, Throwable c) {
			super(m, c);
		}
	}

	public static class DbDown extends LgpError {
		public DbDown(String m) {
			super(m);
		}

		public DbDown(String m, Throwable c) {
			super(m, c);
		}
	}

	public static class ValidationException extends LgpError {
		public ValidationException(String m) {
			super(m);
		}
	}

	public static class DivisionClosedException extends LgpError {
		public DivisionClosedException(String m) {
			super(m);
		}
	}

	public static class NotFoundException extends LgpError {
		public NotFoundException(String m) {
			super(m);
		}
	}

	public static class ConflictException extends LgpError {
		public ConflictException(String m) {
			super(m);
		}
	}

	public static class NotAllowedException extends LgpError {
		public NotAllowedException(String m) {
			super(m);
		}
	}
}
