package lgp.io;

import static org.junit.jupiter.api.Assertions.*;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class EnvTest {

	@TempDir
	Path dir;

	@BeforeEach
	void startFromTheBuiltInDefaults() {
		Env.load(dir.resolve("nothing_here.env").toString());
	}

	private void load(String body) throws IOException {
		Path f = dir.resolve(".env");
		Files.write(f, body.getBytes("UTF-8"));
		Env.load(f.toString());
	}

	@Test
	void theBuiltInDefaultsAreThereWhenTheFileIsMissing() {
		Env.load(dir.resolve("nope.env").toString());
		assertEquals("3306", Env.get("DB_PORT"));
		assertEquals("lgp_web", Env.get("DB_NAME"));
		assertEquals(8080, Env.getInt("API_PORT", 0));
	}

	@Test
	void picksUpLinesAndSkipsCommentsAndBlanks() throws IOException {
		load("# a comment\r\n\r\nAPI_PORT=8123\r\n");
		assertEquals("8123", Env.get("API_PORT"));
	}

	@Test
	void stripsTheQuotesAroundAValue() throws IOException {
		load("DB_PASS=\"sajan@2006\"\r\n");
		assertEquals("sajan@2006", Env.get("DB_PASS"));
	}

	@Test
	void upperCasesTheKeySoTheFileCanBeWrittenEitherWay() throws IOException {
		load("api_port=9000\r\n");
		assertEquals("9000", Env.get("API_PORT"));
		assertEquals("9000", Env.get("api_port"));
	}

	@Test
	void aNumberThatIsNotANumberFallsBackInsteadOfKillingTheBoot() throws IOException {
		load("DB_POOL=lots\r\n");
		assertEquals(3, Env.getInt("DB_POOL", 3));
	}

	@Test
	void blankIsTreatedAsUnsetWhenAskingForADefault() throws IOException {
		load("ALLOW_ORIGIN=\r\n");
		assertEquals("*", Env.get("ALLOW_ORIGIN", "*"));
	}

	@Test
	void resetOnlyReadsAsOneWhenItIsExactlyOne() throws IOException {
		load("RESET=1\r\n");
		assertTrue(Env.resetOn());
		load("RESET=yes\r\n");
		assertFalse(Env.resetOn());
	}

	@Test
	void whereDescribesTheDatabaseForTheBootLine() throws IOException {
		load("DB_USER=lgp\r\nDB_HOST=127.0.0.1\r\nDB_PORT=3306\r\nDB_NAME=lgp_web\r\n");
		assertEquals("lgp@127.0.0.1:3306/lgp_web", Env.where());
	}

	@Test
	void aValueWithAnEqualsInsideItKeepsTheRest() throws IOException {
		load("DB_PASS=a=b=c\r\n");
		assertEquals("a=b=c", Env.get("DB_PASS"));
	}

	@Test
	void aMissingKeyIsAnEmptyStringRatherThanANullPointer() {
		Env.load(dir.resolve("nope.env").toString());
		assertEquals("", Env.get("NOTHING_IN_THE_FILE"));
	}
}
