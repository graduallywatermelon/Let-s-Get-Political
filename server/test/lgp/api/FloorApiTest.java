package lgp.api;

import static org.junit.jupiter.api.Assertions.*;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;

/**
 * Talks to a floor that is actually running, over http, the way the site does. Nothing here is mocked:
 * seats, votes and problems are the real ones out of mysql. Point it somewhere else with
 * -Dapi=http://host:port/api. If nothing is listening the whole set is reported as skipped, not failed.
 */
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class FloorApiTest {

	private static final String BASE = System.getProperty("api", "http://127.0.0.1:8080/api");
	private static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();

	private static String token;

	@BeforeAll
	static void theFloorHasToBeListening() {
		Assumptions.assumeTrue(up(), "nothing answering on " + BASE + " - start it with run.bat api");
	}

	static boolean up() {
		try {
			return send("GET", "/health", null, null).statusCode() == 200;
		}
		catch (Exception e) {
			return false;
		}
	}

	static HttpResponse<String> send(String method, String path, String body, String bearer) throws Exception {
		HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(BASE + path)).timeout(Duration.ofSeconds(10));
		if (bearer != null) {
			b.header("authorization", "Bearer " + bearer);
		}
		if (body != null) {
			b.header("content-type", "application/json").method(method, HttpRequest.BodyPublishers.ofString(body));
		}
		else {
			b.method(method, HttpRequest.BodyPublishers.noBody());
		}
		return HTTP.send(b.build(), HttpResponse.BodyHandlers.ofString());
	}

	static String takeSeat() throws Exception {
		HttpResponse<String> r = send("POST", "/session", "{}", null);
		assertEquals(200, r.statusCode());
		return String.valueOf(Json.readObject(r.body()).get("token"));
	}

	static long anOpenDivision() throws Exception {
		List<Object> bills = Json.readList(send("GET", "/bills", null, null).body());
		long now = System.currentTimeMillis();
		for (Object o : bills) {
			Map<?, ?> b = (Map<?, ?>) o;
			Object closes = b.get("closesAt");
			if (closes instanceof Number && ((Number) closes).longValue() > now) {
				return Long.parseLong(String.valueOf(b.get("id")));
			}
		}
		return -1;
	}

	@Test
	@Order(1)
	void healthSaysTheFloorIsUp() throws Exception {
		HttpResponse<String> r = send("GET", "/health", null, null);
		assertEquals(200, r.statusCode());
		assertTrue(r.body().trim().startsWith("{"));
	}

	@Test
	@Order(2)
	void theIndexListsWhatCanBeCalled() throws Exception {
		HttpResponse<String> r = send("GET", "", null, null);
		assertEquals(200, r.statusCode());
		assertTrue(r.body().contains("bills"));
	}

	@Test
	@Order(3)
	void billsComeBackWithTheFieldsTheCardsRead() throws Exception {
		HttpResponse<String> r = send("GET", "/bills", null, null);
		assertEquals(200, r.statusCode());
		assertTrue(r.body().trim().startsWith("["));
		assertTrue(r.body().contains("\"ref\""));
		assertTrue(r.body().contains("\"name\""));
	}

	@Test
	@Order(4)
	void pagingSendsTheRowsAskedForAndCountsTheRest() throws Exception {
		HttpResponse<String> r = send("GET", "/bills?size=2", null, null);
		assertEquals(200, r.statusCode());
		assertEquals(2, Json.readList(r.body()).size());
		String total = r.headers().firstValue("X-Total-Count").orElse(null);
		assertNotNull(total, "a paged answer has to say how many rows there are in total");
		assertTrue(Long.parseLong(total) >= 2);
	}

	@Test
	@Order(5)
	void noCountHeaderWhenNobodyAskedForPages() throws Exception {
		HttpResponse<String> r = send("GET", "/bills", null, null);
		assertTrue(r.headers().firstValue("X-Total-Count").isEmpty());
	}

	@Test
	@Order(6)
	void aReferenceComesOutOnOneLine() throws Exception {
		for (Object o : Json.readList(send("GET", "/bills", null, null).body())) {
			String ref = String.valueOf(((Map<?, ?>) o).get("ref"));
			assertFalse(ref.contains("\n"), "a reference was served with a newline in it: " + ref);
		}
	}

	@Test
	@Order(7)
	void anUnknownPathIsAProblemNotACrash() throws Exception {
		HttpResponse<String> r = send("GET", "/nothing_like_this", null, null);
		assertEquals(404, r.statusCode());
		assertTrue(r.body().contains("error"));
	}

	@Test
	@Order(8)
	void writesRefuseSomebodyWithoutASeat() throws Exception {
		assertEquals(401, send("POST", "/bills/1/vote", "{\"side\":\"aye\"}", null).statusCode());
	}

	@Test
	@Order(9)
	void aForgedTokenIsRefusedTheSameWay() throws Exception {
		StringBuilder fake = new StringBuilder();
		for (int i = 0; i < 40; i++) {
			fake.append('0');
		}
		assertEquals(401, send("POST", "/bills/1/vote", "{\"side\":\"aye\"}", fake.toString()).statusCode());
	}

	@Test
	@Order(10)
	void aSeatKnowsWhoItIs() throws Exception {
		token = takeSeat();
		assertEquals(40, token.length());
		HttpResponse<String> r = send("GET", "/session", null, token);
		assertEquals(200, r.statusCode());
		assertTrue(r.body().contains("\"signedIn\":true"));
	}

	@Test
	@Order(11)
	void aBallotIsCheckedBeforeItIsCounted() throws Exception {
		token = takeSeat();
		HttpResponse<String> r = send("POST", "/bills/1/vote", "{\"side\":\"maybe\"}", token);
		assertEquals(400, r.statusCode());
		assertTrue(r.body().contains("side"));
	}

	@Test
	@Order(12)
	void aCitizenVotesChangesItAndTakesItBackAgain() throws Exception {
		token = takeSeat();
		long bill = anOpenDivision();
		Assumptions.assumeTrue(bill > 0, "no division is open on this floor at the moment");
		HttpResponse<String> aye = send("POST", "/bills/" + bill + "/vote", "{\"side\":\"aye\"}", token);
		assertEquals(200, aye.statusCode());
		assertTrue(aye.body().contains("\"mine\":\"aye\""));
		HttpResponse<String> nay = send("POST", "/bills/" + bill + "/vote", "{\"side\":\"nay\"}", token);
		assertEquals(200, nay.statusCode());
		assertTrue(nay.body().contains("\"mine\":\"nay\""));
		HttpResponse<String> gone = send("DELETE", "/bills/" + bill + "/vote", null, token);
		assertEquals(200, gone.statusCode());
		assertTrue(gone.body().contains("\"mine\":null"));
	}

	@Test
	@Order(13)
	void takingBackAVoteThatWasNeverCastIsAConflict() throws Exception {
		token = takeSeat();
		long bill = anOpenDivision();
		Assumptions.assumeTrue(bill > 0, "no division is open on this floor at the moment");
		assertEquals(409, send("DELETE", "/bills/" + bill + "/vote", null, token).statusCode());
	}

	@Test
	@Order(14)
	void votingOnABillThatIsNotOnTheFloorIsNotFound() throws Exception {
		token = takeSeat();
		assertEquals(404, send("POST", "/bills/999999/vote", "{\"side\":\"aye\"}", token).statusCode());
	}

	@Test
	@Order(15)
	void aCommentOnNothingIsNotFoundRatherThanAccepted() throws Exception {
		token = takeSeat();
		HttpResponse<String> r = send("POST", "/comments", "{\"ref\":\"bill:999999\",\"text\":\"a point made politely\"}", token);
		assertEquals(404, r.statusCode());
	}

	@Test
	@Order(16)
	void theWiretapSaysWhereEachDispatchCameFrom() throws Exception {
		HttpResponse<String> r = send("GET", "/wiretap", null, null);
		assertEquals(200, r.statusCode());
		assertTrue(r.body().contains("origin"));
	}
}
