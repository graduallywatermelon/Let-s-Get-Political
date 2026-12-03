package lgp.api;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class ProblemsTest {

	@Test
	void badInputCarriesTheFieldTheFormShouldUnderline() {
		Problems.BadInput e = new Problems.BadInput("side", "Say aye or nay.");
		assertEquals("side", e.field);
		assertEquals("Say aye or nay.", e.getMessage());
	}

	@Test
	void everyProblemIsUncheckedSoTheRouterCanCatchThemAllInOnePlace() {
		assertInstanceOf(RuntimeException.class, new Problems.BadInput("title", "x"));
		assertInstanceOf(RuntimeException.class, new Problems.NotFound("x"));
		assertInstanceOf(RuntimeException.class, new Problems.Conflict("x"));
		assertInstanceOf(RuntimeException.class, new Problems.Closed("x"));
		assertInstanceOf(RuntimeException.class, new Problems.TooOften("x"));
		assertInstanceOf(RuntimeException.class, new Problems.NoSeat());
	}

	@Test
	void aClosedDivisionIsNotTheSameProblemAsAnUnknownOne() {
		assertNotEquals(new Problems.Closed("closed").getClass(), new Problems.NotFound("missing").getClass());
	}

	@Test
	void noSeatExplainsHowToGetOne() {
		assertTrue(new Problems.NoSeat().getMessage().contains("POST /api/session"));
	}

	@Test
	void aConflictKeepsTheReasonTheCitizenHasToRead() {
		assertEquals("That address is already on the order paper.",
				new Problems.Conflict("That address is already on the order paper.").getMessage());
	}
}
