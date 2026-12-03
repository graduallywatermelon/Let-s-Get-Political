package lgp.api;

import static org.junit.jupiter.api.Assertions.*;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

class JsonTest {

	@Test
	void writesAMapInTheOrderItWasBuilt() {
		String out = Json.write(Json.map("ref", "COM(2026) 12", "ayes", 4L, "mine", null));
		assertEquals("{\"ref\":\"COM(2026) 12\",\"ayes\":4,\"mine\":null}", out);
	}

	@Test
	void writesNumbersAndBooleansWithoutQuotes() {
		assertEquals("{\"a\":4,\"b\":2.5,\"c\":true,\"d\":false}",
				Json.write(Json.map("a", 4L, "b", 2.5, "c", Boolean.TRUE, "d", Boolean.FALSE)));
	}

	@Test
	void quotesAnythingThatIsNotAValue() {
		assertEquals("{\"n\":42}", Json.write(Json.map("n", 42)));
		assertEquals("[\"1\",\"2\"]", Json.write(Json.list("1", "2")));
	}

	@Test
	void escapesTheCharactersThatWouldBreakTheDocument() {
		assertEquals("\"say \\\"hi\"", Json.write("say \"hi"));
		String out = Json.write("line1\nline2\ttabbed \\ back");
		assertEquals("\"line1\\nline2\\ttabbed \\\\ back\"", out);
	}

	@Test
	void escapesControlCharactersAsUnicode() {
		assertEquals("\"a\\u0001b\"", Json.write("a" + (char) 1 + "b"));
	}

	@Test
	void leavesOrdinaryPunctuationAlone() {
		assertEquals("\"— · é\"", Json.write("— · é"));
	}

	@Test
	void readsBackWhatItWrote() {
		Map<String, Object> original = Json.map("id", "1", "clauses", Json.list("one", "two"),
				"nested", Json.map("pct", 67L, "open", Boolean.TRUE));
		Object back = Json.read(Json.write(original));
		assertTrue(back instanceof Map);
		Map<?, ?> m = (Map<?, ?>) back;
		assertEquals("1", m.get("id"));
		assertEquals(Arrays.asList("one", "two"), m.get("clauses"));
		assertEquals(67L, ((Map<?, ?>) m.get("nested")).get("pct"));
		assertEquals(Boolean.TRUE, ((Map<?, ?>) m.get("nested")).get("open"));
	}

	@Test
	void readsWholeNumbersAndDecimalNumbersApart() {
		assertEquals(4L, Json.read("4"));
		assertEquals(4.5, Json.read("4.5"));
		assertEquals(-2L, Json.read("-2"));
	}

	@Test
	void readsTheWordsTrueFalseNullAsThemselves() {
		assertEquals(Boolean.TRUE, Json.read("true"));
		assertEquals(Boolean.FALSE, Json.read("false"));
		assertNull(Json.read("null"));
	}

	@Test
	void readsUnescapedUnicodeOutOfAComment() {
		assertEquals("café", Json.read("\"caf\\u00e9\""));
	}

	@Test
	void anEmptyBodyReadsAsAnEmptyObject() {
		Map<String, Object> m = Json.readObject("");
		assertTrue(m.isEmpty());
		assertTrue(Json.readObject(null).isEmpty());
	}

	@Test
	void readListTakesAJsonArrayOrGivesNothing() {
		assertEquals(Arrays.asList("a", "b"), Json.readList("[\"a\",\"b\"]"));
		assertTrue(Json.readList("{}").isEmpty());
		assertTrue(Json.readList(null).isEmpty());
	}

	@Test
	void readObjectRefusesAnArray() {
		IllegalArgumentException e = assertThrows(IllegalArgumentException.class, () -> Json.readObject("[1,2]"));
		assertTrue(e.getMessage().contains("expected a json object"));
	}

	@Test
	void refusesTrailingGarbage() {
		assertThrows(IllegalArgumentException.class, () -> Json.read("{\"a\":1} trailing"));
	}

	@Test
	void refusesAnUnterminatedString() {
		assertThrows(IllegalArgumentException.class, () -> Json.read("\"no end"));
	}

	@Test
	void refusesAMissingComma() {
		assertThrows(IllegalArgumentException.class, () -> Json.read("[1 2]"));
	}

	@Test
	void refusesTextThatIsNotAValueAtAll() {
		assertThrows(IllegalArgumentException.class, () -> Json.read("hello"));
	}

	@Test
	void listAndMapHelpersAreIndependentCopies() {
		List<Object> l = new ArrayList<Object>(Json.list(1, 2));
		l.add(3);
		assertEquals(3, l.size());
		assertEquals(2, Json.list(1, 2).size());
	}
}
