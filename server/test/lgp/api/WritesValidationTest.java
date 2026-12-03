package lgp.api;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class WritesValidationTest {

	@Test
	void anAddressThePaperCanBePostedTo() {
		assertTrue(Writes.looksLikeEmail("citizen@example.org"));
	}

	@Test
	void aSubAddressAndADottedDomainAreStillOneAddress() {
		assertTrue(Writes.looksLikeEmail("delegation+paper@committee.gov.in"));
	}

	@Test
	void needsAnAt() {
		assertFalse(Writes.looksLikeEmail("citizen.example.org"));
	}

	@Test
	void needsADotAfterTheAt() {
		assertFalse(Writes.looksLikeEmail("citizen@example"));
	}

	@Test
	void needsSomethingAfterTheDot() {
		assertFalse(Writes.looksLikeEmail("citizen@example."));
	}

	@Test
	void nothingGoesBeforeTheAt() {
		assertFalse(Writes.looksLikeEmail("@example.org"));
	}

	@Test
	void noSpacesInsideAnAddress() {
		assertFalse(Writes.looksLikeEmail("citizen @example.org"));
		assertFalse(Writes.looksLikeEmail("citizen@example .org"));
	}

	@Test
	void tooShortToBeRealIsRefused() {
		assertFalse(Writes.looksLikeEmail("a@b.c"));
		assertFalse(Writes.looksLikeEmail(""));
	}

	@Test
	void tooLongToBeRealIsRefused() {
		StringBuilder longOne = new StringBuilder();
		for (int i = 0; i < 190; i++) {
			longOne.append('a');
		}
		longOne.append("@example.org");
		assertFalse(Writes.looksLikeEmail(longOne.toString()));
	}
}
