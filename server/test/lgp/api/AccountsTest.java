package lgp.api;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class AccountsTest {

	@Test
	void aStoredPasswordSaysHowItWasMade() {
		String stored = Accounts.hash("meadow42");
		assertTrue(stored.startsWith("pbkdf2:sha256:120000$"), stored);
		assertEquals(3, stored.split("\\$").length);
		assertTrue(stored.length() <= 200, "it has to fit the column");
		assertFalse(stored.contains("meadow42"));
	}

	@Test
	void theRightPasswordMatchesAndTheWrongOneDoesNot() {
		String stored = Accounts.hash("meadow42");
		assertTrue(Accounts.matches("meadow42", stored));
		assertFalse(Accounts.matches("Meadow42", stored));
		assertFalse(Accounts.matches("meadow4", stored));
		assertFalse(Accounts.matches("", stored));
		assertFalse(Accounts.matches(null, stored));
	}

	@Test
	void theSamePasswordTwiceIsStoredDifferently() {
		String a = Accounts.hash("meadow42");
		String b = Accounts.hash("meadow42");
		assertNotEquals(a, b, "the salt has to differ or two people share a hash");
		assertTrue(Accounts.matches("meadow42", a));
		assertTrue(Accounts.matches("meadow42", b));
	}

	@Test
	void aRowWithNoPasswordCanNeverBeSignedInto() {
		assertFalse(Accounts.matches("anything", null));
		assertFalse(Accounts.matches("anything", ""));
	}

	@Test
	void aMangledStoredHashIsRefusedRatherThanThrowing() {
		assertFalse(Accounts.matches("meadow42", "md5:deadbeef"));
		assertFalse(Accounts.matches("meadow42", "pbkdf2:sha256:120000$nothex$noreither"));
		assertFalse(Accounts.matches("meadow42", "pbkdf2:sha256:notanumber$00$00"));
		assertFalse(Accounts.matches("meadow42", "pbkdf2:sha256:120000$00"));
		String stored = Accounts.hash("meadow42");
		assertFalse(Accounts.matches("meadow42", stored.substring(0, stored.length() - 2) + "00"));
	}

	@Test
	void aNameOnTheRegisterIsSomeThingYouCanType() {
		assertDoesNotThrow(() -> Accounts.okUsername("rhea.m"));
		assertDoesNotThrow(() -> Accounts.okUsername("a_b-c"));
		assertDoesNotThrow(() -> Accounts.okUsername("abc"));
		assertFieldIs("username", () -> Accounts.okUsername("rh"));
		assertFieldIs("username", () -> Accounts.okUsername("x".repeat(33)));
		assertFieldIs("username", () -> Accounts.okUsername("two words"));
		assertFieldIs("username", () -> Accounts.okUsername("rhea@example.org"));
	}

	@Test
	void aPasswordHasToBeLongEnoughAndHaveBothLettersAndNumbers() {
		assertDoesNotThrow(() -> Accounts.okPassword("meadow42", "rhea.m"));
		assertDoesNotThrow(() -> Accounts.okPassword("12345678abc", "rhea.m"));
		assertFieldIs("pass", () -> Accounts.okPassword("meadow4", "rhea.m"));
		assertFieldIs("pass", () -> Accounts.okPassword("alphabetical", "rhea.m"));
		assertFieldIs("pass", () -> Accounts.okPassword("12345678", "rhea.m"));
		assertFieldIs("pass", () -> Accounts.okPassword("rhea.m12", "rhea.m"));
		assertFieldIs("pass", () -> Accounts.okPassword("x".repeat(200) + "1", "rhea.m"));
	}

	private static void assertFieldIs(String field, Runnable r) {
		Problems.BadInput e = assertThrows(Problems.BadInput.class, r::run);
		assertEquals(field, e.field);
		assertFalse(e.getMessage().isEmpty());
	}
}
