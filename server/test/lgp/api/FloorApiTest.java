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
		return join("junit" + System.nanoTime());
	}

	static HttpResponse<String> join(String username, String pass, String name) throws Exception {
		return send("POST", "/accounts",
				"{\"username\":\"" + username + "\",\"pass\":\"" + pass + "\",\"name\":\"" + name + "\"}", null);
	}

	static String join(String username) throws Exception {
		HttpResponse<String> r = join(username, "floorpass42", "JUnit Clerk");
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
		assertTrue(r.body().contains("\"username\""));
		assertTrue(r.body().contains("JUnit Clerk"));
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

	@Test
	@Order(17)
	void anAccountIsRegisteredAndSignedStraightIn() throws Exception {
		String name = "junit" + System.nanoTime();
		HttpResponse<String> made = join(name, "floorpass42", "Preet Kaur");
		assertEquals(200, made.statusCode());
		assertTrue(made.body().contains("Preet Kaur"));
		String t = String.valueOf(Json.readObject(made.body()).get("token"));
		HttpResponse<String> who = send("GET", "/session", null, t);
		assertTrue(who.body().contains("\"signedIn\":true"));
		HttpResponse<String> again = send("POST", "/session", "{\"username\":\"" + name + "\",\"pass\":\"floorpass42\"}", null);
		assertEquals(200, again.statusCode());
		assertNotEquals(t, String.valueOf(Json.readObject(again.body()).get("token")));
	}

	@Test
	@Order(18)
	void aNameAlreadyOnTheRegisterIsRefused() throws Exception {
		String name = "junit" + System.nanoTime();
		assertEquals(200, join(name, "floorpass42", "Once").statusCode());
		HttpResponse<String> twice = join(name, "floorpass42", "Twice");
		assertEquals(409, twice.statusCode());
		assertTrue(twice.body().contains("register"));
	}

	@Test
	@Order(19)
	void aWrongPasswordAndAnUnknownNameFailTheSameWay() throws Exception {
		String name = "junit" + System.nanoTime();
		join(name, "floorpass42", "Kept");
		HttpResponse<String> wrongPass = send("POST", "/session",
				"{\"username\":\"" + name + "\",\"pass\":\"otherpass42\"}", null);
		HttpResponse<String> nobody = send("POST", "/session",
				"{\"username\":\"nosuchperson99\",\"pass\":\"otherpass42\"}", null);
		assertEquals(401, wrongPass.statusCode());
		assertEquals(401, nobody.statusCode());
		assertTrue(wrongPass.body().contains("BAD_CREDENTIALS"));
		assertEquals(nobody.body(), wrongPass.body());
		assertFalse(wrongPass.body().contains("unknown name"));
	}

	@Test
	@Order(20)
	void aPasswordHasToShowSomethingForItself() throws Exception {
		HttpResponse<String> shortOne = join("junit" + System.nanoTime(), "ab1", "Short");
		assertEquals(400, shortOne.statusCode());
		assertTrue(shortOne.body().contains("\"field\":\"pass\""));
		HttpResponse<String> noDigit = join("junit" + System.nanoTime(), "alphabetical", "NoDigit");
		assertEquals(400, noDigit.statusCode());
		HttpResponse<String> weirdName = join("junit two", "floorpass42", "Spaces");
		assertEquals(400, weirdName.statusCode());
		assertTrue(weirdName.body().contains("\"field\":\"username\""));
	}

	@Test
	@Order(21)
	void signingOutEndsTheTokenEverywhereNotJustHere() throws Exception {
		String t = takeSeat();
		assertEquals(200, send("GET", "/session", null, t).statusCode());
		assertEquals(200, send("DELETE", "/session", null, t).statusCode());
		assertEquals(401, send("POST", "/bills/1/vote", "{\"side\":\"aye\"}", t).statusCode());
		assertTrue(send("GET", "/session", null, t).body().contains("\"signedIn\":false"));
	}

	@Test
	@Order(22)
	void nobodyIsSeatedQuietlyAnymore() throws Exception {
		assertEquals(401, send("POST", "/session", "{}", null).statusCode());
		assertEquals(401, send("POST", "/bills/1/vote", "{\"side\":\"aye\"}", null).statusCode());
	}

	@Test
	@Order(23)
	void theWiretapRotatesBetweenDesksRatherThanLeadingWithOne() throws Exception {
		Map<?, ?> body = Json.readObject(send("GET", "/wiretap?origin=scraped&size=40", null, null).body());
		List<?> items = (List<?>) body.get("items");
		assertTrue(items.size() >= 8, "not enough scraped dispatches to judge: run scrape-wiretap.bat");
		Map<String, Integer> desks = new java.util.LinkedHashMap<String, Integer>();
		for (Object o : items.subList(0, 8)) {
			String key = String.valueOf(((Map<?, ?>) o).get("source"));
			String desk = key.contains("-") ? key.substring(0, key.indexOf('-')) : key;
			Integer seen = desks.get(desk);
			desks.put(desk, seen == null ? Integer.valueOf(1) : Integer.valueOf(seen.intValue() + 1));
		}
		assertTrue(desks.size() >= 3, "the first eight come from " + desks.size() + " desk(s): " + desks);
		for (Map.Entry<String, Integer> each : desks.entrySet()) {
			assertTrue(each.getValue().intValue() <= 3, each.getKey() + " holds " + each.getValue() + " of the first eight");
		}
	}

	@Test
	@Order(27)
	void theWiretapLeadsWithWhatSeveralOutletsFiled() throws Exception {
		Map<?, ?> body = Json.readObject(send("GET", "/wiretap?size=80", null, null).body());
		List<?> items = (List<?>) body.get("items");
		int shared = 0;
		long sharedAt = 0;
		long aloneAt = 0;
		int alone = 0;
		for (int i = 0; i < items.size(); i++) {
			Map<?, ?> it = (Map<?, ?>) items.get(i);
			assertNotNull(it.get("outlets"), "row " + (i + 1) + " does not say how many outlets filed it");
			int outlets = ((Number) it.get("outlets")).intValue();
			if (outlets > 1) {
				shared++;
				sharedAt += i;
			} else {
				alone++;
				aloneAt += i;
			}
		}
		Assumptions.assumeTrue(shared >= 4, "only " + shared + " dispatches share a story: run scrape-wiretap.bat");
		Map<?, ?> first = (Map<?, ?>) items.get(0);
		assertTrue(((Number) first.get("outlets")).intValue() > 1, "the feed opens on a story nobody else filed");
		double early = (double) sharedAt / shared;
		double late = (double) aloneAt / alone;
		assertTrue(early < late, "shared dispatches sit at row " + (early + 1) + " on average, alone ones at " + (late + 1));
	}

	@Test
	@Order(28)
	void whatTheDeskPutFirstComesFirst() throws Exception {
		Map<?, ?> body = Json.readObject(send("GET", "/wiretap?origin=scraped&size=12", null, null).body());
		List<?> items = (List<?>) body.get("items");
		int leads = 0;
		int lastLead = -1;
		int firstAlone = -1;
		for (int i = 0; i < items.size(); i++) {
			Map<?, ?> it = (Map<?, ?>) items.get(i);
			assertNotNull(it.get("lead"), "row " + (i + 1) + " does not say whether it leads");
			if (((Number) it.get("lead")).intValue() > 0) {
				leads++;
				lastLead = i;
			} else if (firstAlone < 0) {
				firstAlone = i;
			}
		}
		Assumptions.assumeTrue(leads > 0, "no leads are set: lead.bat --set 1 <story key> why");
		assertTrue(firstAlone < 0 || lastLead < firstAlone, "a dispatch that leads nothing sits above the leads");
		Map<?, ?> top = (Map<?, ?>) items.get(0);
		assertEquals(1, ((Number) top.get("lead")).intValue());
		assertFalse(String.valueOf(top.get("leadNote")).isEmpty(), "the lead story gives no reason for being there");
	}

	@Test
	@Order(24)
	void everyRowNamesItsDeskAndWhereThatDeskSits() throws Exception {
		Map<?, ?> body = Json.readObject(send("GET", "/wiretap?origin=scraped&size=60", null, null).body());
		List<?> items = (List<?>) body.get("items");
		Map<String, Integer> desks = new java.util.LinkedHashMap<String, Integer>();
		String story = "";
		for (Object o : items) {
			Map<?, ?> it = (Map<?, ?>) o;
			int lean = ((Number) it.get("lean")).intValue();
			assertTrue(lean >= -3 && lean <= 3, "a lean outside -3..3 is not a rating: " + lean);
			assertTrue(!String.valueOf(it.get("deskLabel")).isEmpty(), "no paper named on " + it.get("id"));
			desks.put(String.valueOf(it.get("deskLabel")), Integer.valueOf(lean));
			if (story.isEmpty() && ((Number) it.get("peers")).intValue() > 1) {
				story = String.valueOf(it.get("story"));
			}
		}
		assertTrue(desks.size() >= 8, "the wire should be many desks, saw " + desks.size());
		boolean left = false;
		boolean right = false;
		for (Integer lean : desks.values()) {
			left = left || lean.intValue() < 0;
			right = right || lean.intValue() > 0;
		}
		assertTrue(left && right, "the desks should span both sides: " + desks);
		assertTrue(!story.isEmpty(), "nothing on the wire is filed by two desks; run the scraper");
	}

	@Test
	@Order(25)
	void aStoryAnswersWithEveryDeskThatFiledItReadLeftToRight() throws Exception {
		Map<?, ?> body = Json.readObject(send("GET", "/wiretap?origin=scraped&size=60", null, null).body());
		String story = "";
		for (Object o : (List<?>) body.get("items")) {
			Map<?, ?> it = (Map<?, ?>) o;
			if (((Number) it.get("peers")).intValue() > 1) {
				story = String.valueOf(it.get("story"));
				break;
			}
		}
		Map<?, ?> group = Json.readObject(send("GET", "/wiretap/story/" + story, null, null).body());
		List<?> peers = (List<?>) group.get("items");
		assertTrue(peers.size() >= 2, "a story with peers must return them all, got " + peers.size());
		int last = -4;
		for (Object o : peers) {
			int lean = ((Number) ((Map<?, ?>) o).get("lean")).intValue();
			assertTrue(lean >= last, "the compare list should read left to right, saw " + lean + " after " + last);
			last = lean;
		}
		assertEquals(404, send("GET", "/wiretap/story/no-such-story", null, null).statusCode());
	}

	@Test
	@Order(29)
	void anEventSeveralDesksFiledComesDownTheWireOnce() throws Exception {
		Map<?, ?> body = Json.readObject(send("GET", "/wiretap?origin=scraped&size=500", null, null).body());
		List<?> items = (List<?>) body.get("items");
		Assumptions.assumeTrue(items.size() >= 8, "not enough scraped dispatches to judge");
		Map<String, Integer> stories = new java.util.LinkedHashMap<String, Integer>();
		Map<?, ?> shared = null;
		for (Object o : items) {
			Map<?, ?> it = (Map<?, ?>) o;
			String story = String.valueOf(it.get("story"));
			if (!story.isEmpty() && !"null".equals(story)) {
				Integer seen = stories.get(story);
				stories.put(story, seen == null ? Integer.valueOf(1) : Integer.valueOf(seen.intValue() + 1));
			}
			if (shared == null && ((Number) it.get("outlets")).intValue() > 1) {
				shared = it;
			}
		}
		for (Map.Entry<String, Integer> each : stories.entrySet()) {
			assertTrue(each.getValue().intValue() == 1, "story " + each.getKey() + " is on the wire "
					+ each.getValue() + " times: one event should be one card with the other desks inside it");
		}
		Assumptions.assumeTrue(shared != null, "no event is filed by two desks right now: run scrape-wiretap.bat");
		assertEquals(((Number) shared.get("peers")).intValue(), ((List<?>) Json.readObject(send("GET", "/wiretap/story/"
				+ java.net.URLEncoder.encode(String.valueOf(shared.get("story")), "UTF-8"), null, null)
				.body()).get("items")).size(), "the card folded desks in that the story itself does not carry");
		Assumptions.assumeTrue(items.size() < 500, "the wire is bigger than one page, the count needs a second look");
		assertEquals(items.size(), ((Number) Json.readObject(send("GET", "/wiretap?origin=scraped&size=1", null, null)
				.body()).get("total")).intValue(), "total should count stories, not the dispatches behind them");
	}

	@Test
	@Order(26)
	void eachDeskCountsItsOwnDispatches() throws Exception {
		assertEquals(totalOf(""), totalOf("scraped") + totalOf("web"));
		assertTrue(totalOf("web") < totalOf(""), "the written desk is not the whole wire");
	}

	static int totalOf(String origin) throws Exception {
		String query = origin.isEmpty() ? "?size=500" : "?size=500&origin=" + origin;
		Map<?, ?> body = Json.readObject(send("GET", "/wiretap" + query, null, null).body());
		return ((Number) body.get("total")).intValue();
	}
}
