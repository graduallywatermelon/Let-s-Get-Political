package lgp.api;

import java.io.*;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.Executors;
import com.sun.net.httpserver.*;
import lgp.db.Db;
import lgp.io.Env;

public class ApiServer {

	private static final long BOOT = System.currentTimeMillis();

	private final HttpServer server;
	private final int port;
	private final Writes writes = new Writes();
	private final Static site;

	public ApiServer(int port) throws IOException {
		this.port = port;
		this.server = HttpServer.create(new InetSocketAddress("127.0.0.1", port), 0);
		server.setExecutor(Executors.newFixedThreadPool(Env.getInt("API_THREADS_MAX", 16)));
		server.createContext("/api", ex -> route(ex));
		Static page = new Static(Env.get("WEB_DIR", "../dist"));
		if (!page.ready()) {
			page = new Static("dist");
		}
		this.site = page;
		if (site.ready()) {
			site.attach(server, port);
		}
	}

	public void start() {
		server.start();
		System.out.println("api listening on http://127.0.0.1:" + port + "/api");
	}

	public void stop() {
		server.stop(0);
	}

	private void route(HttpExchange ex) throws IOException {
		long began = System.currentTimeMillis();
		String method = ex.getRequestMethod();
		String path = ex.getRequestURI().getPath();
		int code = 500;
		try {
			if ("OPTIONS".equals(method)) {
				code = send(ex, 204, null, "text/plain");
				return;
			}
			Map<String, String> q = query(ex.getRequestURI().getRawQuery());
			Signer me = who(ex);
			Object body = dispatch(method, path, q, me, readBody(ex), ex);
			if (body == null) {
				code = send(ex, 404, Json.write(err("NOT_FOUND", "nothing at " + method + " " + path, null)),
						"application/json");
				return;
			}
			code = send(ex, 200, Json.write(body), "application/json");
		} catch (Problems.BadInput e) {
			code = send(ex, 400, Json.write(err("INVALID", e.getMessage(), e.field)), "application/json");
		} catch (Problems.NotFound e) {
			code = send(ex, 404, Json.write(err("NOT_FOUND", e.getMessage(), null)), "application/json");
		} catch (Problems.Conflict e) {
			code = send(ex, 409, Json.write(err("CONFLICT", e.getMessage(), null)), "application/json");
		} catch (Problems.Closed e) {
			code = send(ex, 409, Json.write(err("DIVISION_CLOSED", e.getMessage(), "side")), "application/json");
		} catch (Problems.TooOften e) {
			code = send(ex, 429, Json.write(err("TOO_MANY", e.getMessage(), null)), "application/json");
		} catch (Problems.NoSeat e) {
			code = send(ex, 401, Json.write(err("NO_SEAT", e.getMessage(), null)), "application/json");
		} catch (Problems.BadCredentials e) {
			code = send(ex, 401, Json.write(err("BAD_CREDENTIALS", e.getMessage(), "pass")), "application/json");
		} catch (NumberFormatException e) {
			code = send(ex, 400, Json.write(err("BAD_ID", "ids are numbers or an L- pair ref, not words", "id")),
					"application/json");
		} catch (Db.DbDown e) {
			System.out.println("500 on " + method + " " + path + " : " + e.getMessage());
			code = send(ex, 500, Json.write(err("DB_DOWN", "the database did not answer", null)), "application/json");
		} catch (Exception e) {
			System.out.println("500 on " + method + " " + path + " : " + e);
			code = send(ex, 500, Json.write(err("SERVER", "something broke server side", null)), "application/json");
		} finally {
			if ("1".equals(Env.get("API_LOG", "1"))) {
				System.out.println(code + " " + method + " " + path + "  " + (System.currentTimeMillis() - began) + "ms");
			}
			ex.close();
		}
	}

	private Object dispatch(String method, String path, Map<String, String> q, Signer me, Map<String, Object> body,
			HttpExchange ex) {
		String[] seg = path.split("/");
		if (seg.length < 3) {
			return index();
		}
		String root = seg[2];
		boolean get = "GET".equals(method);

		if ("health".equals(root)) {
			return health();
		}

		if ("session".equals(root)) {
			if (get) {
				if (me == null) {
					return Json.map("signedIn", false);
				}
				return Json.map("signedIn", true, "id", String.valueOf(me.id), "username", me.username, "name", me.name,
						"standing", me.standing);
			}
			if ("DELETE".equals(method)) {
				return Accounts.signOut(bearer(ex));
			}
			return Accounts.signIn(body);
		}

		if ("accounts".equals(root)) {
			return get || seg.length > 3 ? null : Accounts.signUp(body);
		}

		if ("bills".equals(root)) {
			if (seg.length == 3) {
				if (!get) {
					return writes.tableBill(seat(me), body);
				}
				return page(ex, q, Views.bills(q.get("org"), q.get("q"), q.get("status"), idOf(me), q.get("size"),
						q.get("page")));
			}
			long id = Long.parseLong(seg[3]);
			if (seg.length == 4) {
				return get ? Views.bill(id, idOf(me)) : null;
			}
			String tail = seg[4];
			if (get) {
				if ("clauses".equals(tail)) {
					return Views.clauses(id);
				}
				if ("amendments".equals(tail)) {
					return Views.amendments(id, idOf(me));
				}
				if ("tally".equals(tail)) {
					return Views.tally(id, idOf(me));
				}
				if ("comments".equals(tail)) {
					return page(ex, q, Views.comments("BILL", id, idOf(me), q.get("size"), q.get("page")));
				}
				return null;
			}
			if ("vote".equals(tail)) {
				return "DELETE".equals(method) ? writes.retractVote(id, seat(me)) : writes.vote(id, seat(me), body);
			}
			if ("amendments".equals(tail)) {
				return writes.amend(id, seat(me), body);
			}
			if ("cosign".equals(tail)) {
				return writes.cosign(id, seat(me));
			}
			return null;
		}

		if ("amendments".equals(root) && seg.length >= 5 && "second".equals(seg[4])) {
			return writes.second(Long.parseLong(seg[3]), seat(me), !"DELETE".equals(method));
		}

		if ("ledger".equals(root)) {
			if (seg.length == 3) {
				if (!get) {
					return writes.fileLedger(seat(me), body);
				}
				return page(ex, q, Views.ledger(q.get("org"), q.get("q"), idOf(me), q.get("size"), q.get("page")));
			}
			String ref = seg[3];
			if (seg.length == 4) {
				return get ? Views.ledgerOne(ref, idOf(me)) : null;
			}
			if ("verify".equals(seg[4])) {
				return writes.verify(ref, seat(me), !"DELETE".equals(method));
			}
			if ("comments".equals(seg[4]) && get) {
				return commentsFor("LEDGER", ref, idOf(me), ex, q);
			}
			return null;
		}

		if ("comments".equals(root)) {
			if (get) {
				String ref = q.get("ref");
				if (ref == null || !ref.contains(":")) {
					return Json.list();
				}
				String[] pair = ref.split(":", 2);
				Long target = lgp.db.Seed.targetId(pair[0].toUpperCase(), pair[1].trim());
				if (target == null) {
					return Json.list();
				}
				return page(ex, q, Views.comments(pair[0].toUpperCase(), target.longValue(), idOf(me), q.get("size"),
						q.get("page")));
			}
			return writes.comment(seat(me), body);
		}

		if ("reports".equals(root)) {
			if (get) {
				String refId = q.get("refId") == null ? q.get("ref_id") : q.get("refId");
				return Views.reports(q.get("kind"), refId);
			}
			return writes.report(seat(me), body);
		}

		if ("wiretap".equals(root)) {
			if (seg.length == 3) {
				return Views.wiretap(q.get("origin"), q.get("size"), q.get("page"));
			}
			String slug = seg[3];
			if (seg.length == 4) {
				return Views.wiretapOne(slug, idOf(me));
			}
			if ("story".equals(slug) && seg.length == 5 && get) {
				Map<String, Object> story = Views.wireStory(seg[4]);
				if (story == null) {
					throw new Problems.NotFound("Nothing filed under that story.");
				}
				return story;
			}
			if ("comments".equals(seg[4]) && get) {
				return commentsFor("WIRETAP", slug, idOf(me), ex, q);
			}
			return null;
		}

		if ("subscriptions".equals(root) && !get) {
			return writes.subscribe(body);
		}

		return null;
	}

	private Object commentsFor(String type, String id, Long me, HttpExchange ex, Map<String, String> q) {
		Long target = lgp.db.Seed.targetId(type, id);
		if (target == null) {
			throw new Problems.NotFound("Nothing on the floor called " + type.toLowerCase() + ":" + id + ".");
		}
		return page(ex, q, Views.comments(type, target.longValue(), me, q.get("size"), q.get("page")));
	}

	// a page still comes back as a plain array; how many rows there are in total rides in the header
	private static Object page(HttpExchange ex, Map<String, String> q, Views.Slice slice) {
		if (q.get("size") != null) {
			ex.getResponseHeaders().set("X-Total-Count", String.valueOf(slice.total));
			ex.getResponseHeaders().set("X-Page", q.get("page") == null ? "1" : q.get("page"));
		}
		return slice.rows;
	}

	private static Long idOf(Signer me) {
		return me == null ? null : Long.valueOf(me.id);
	}

	private static Signer seat(Signer me) {
		if (me == null) {
			throw new Problems.NoSeat();
		}
		return me;
	}

	private static Signer who(HttpExchange ex) {
		return Signer.find(bearer(ex));
	}

	private static String bearer(HttpExchange ex) {
		String header = ex.getRequestHeaders().getFirst("Authorization");
		if (header == null) {
			return null;
		}
		return header.startsWith("Bearer ") ? header.substring(7).trim() : header.trim();
	}

	private Map<String, Object> readBody(HttpExchange ex) throws IOException {
		String method = ex.getRequestMethod();
		if ("GET".equals(method) || "HEAD".equals(method) || "OPTIONS".equals(method)) {
			return new LinkedHashMap<String, Object>();
		}
		int max = Env.getInt("MAX_BODY_BYTES", 65536);
		String declared = ex.getRequestHeaders().getFirst("Content-Length");
		if (declared != null && parse(declared) > max) {
			throw new Problems.BadInput("body", "That is a " + declared + " byte message, the cap is " + max);
		}
		ByteArrayOutputStream buf = new ByteArrayOutputStream();
		byte[] chunk = new byte[4096];
		long total = 0;
		try (InputStream in = ex.getRequestBody()) {
			int read;
			while ((read = in.read(chunk)) > 0) {
				total += read;
				if (total > max) {
					throw new Problems.BadInput("body", "Message bigger than " + max + " bytes");
				}
				buf.write(chunk, 0, read);
			}
		}
		if (buf.size() == 0) {
			return new LinkedHashMap<String, Object>();
		}
		try {
			return Json.readObject(new String(buf.toByteArray(), StandardCharsets.UTF_8));
		} catch (IllegalArgumentException e) {
			throw new Problems.BadInput("body", "That was not json: " + e.getMessage());
		}
	}

	private static long parse(String s) {
		try {
			return Long.parseLong(s.trim());
		} catch (NumberFormatException e) {
			return 0;
		}
	}

	private Object index() {
		List<Object> read = new ArrayList<Object>();
		read.add("GET /api/health");
		read.add("GET /api/bills?org=&q=&status=  (add size=20&page=2; the total is in X-Total-Count)");
		read.add("GET /api/bills/{id} | /clauses | /amendments | /tally | /comments");
		read.add("GET /api/comments?ref=bill:1 | ledger:L-01 | wiretap:<slug>  (size= and page= work here too)");
		read.add("GET /api/ledger?org=&q= | /api/ledger/L-01");
		read.add("GET /api/wiretap?origin=web|scraped&size=20&page=1 | /api/wiretap/{slug} | /api/wiretap/story/{key}");
		read.add("GET /api/reports?kind=bill&refId=1");
		List<Object> write = new ArrayList<Object>();
		write.add("POST /api/accounts {username,pass,name?}  (sign up, answers with a token and signs you in)");
		write.add("POST /api/session {username,pass}  |  GET /api/session  |  DELETE /api/session");
		write.add("POST|DELETE /api/bills/{id}/vote {side}");
		write.add("POST /api/comments {ref,text,standing}");
		write.add("POST /api/bills/{id}/amendments {clauseNo,wording,rationale}");
		write.add("POST|DELETE /api/amendments/{id}/second");
		write.add("POST /api/bills {title,desc,body,category}");
		write.add("POST /api/ledger {person,role,thenQuote,nowQuote,context}");
		write.add("POST|DELETE /api/ledger/L-01/verify");
		write.add("POST /api/reports {kind,refId,reason,note}");
		write.add("POST /api/subscriptions {email}");
		return Json.map("service", "lets-get-political", "ok", true, "read", read, "write", write, "auth",
				"writes need Authorization: Bearer <token> from POST /api/session");
	}

	private Object health() {
		return Json.map("ok", true, "db", Env.where(), "mysql", Db.one("select version()", rs -> rs.getString(1)),
				"bills", Db.count("bills"), "clauses", Db.count("bill_clauses"), "votes", Db.count("votes"),
				"comments", Db.count("comments"), "ledger", Db.count("ledger"), "wiretap", Db.count("wiretap_items"),
				"seats", Db.count("sessions"), "pool", Db.poolLine(), "builtPage", site.ready(), "uptimeMs",
				System.currentTimeMillis() - BOOT);
	}

	static Map<String, String> query(String raw) {
		Map<String, String> out = new LinkedHashMap<String, String>();
		if (raw == null || raw.isEmpty()) {
			return out;
		}
		for (String pair : raw.split("&")) {
			int eq = pair.indexOf('=');
			String k = eq < 0 ? pair : pair.substring(0, eq);
			String v = eq < 0 ? "" : pair.substring(eq + 1);
			out.put(decode(k), decode(v));
		}
		return out;
	}

	private static String decode(String s) {
		try {
			return java.net.URLDecoder.decode(s, "UTF-8");
		} catch (UnsupportedEncodingException e) {
			return s;
		}
	}

	private int send(HttpExchange ex, int code, String body, String type) throws IOException {
		ex.getResponseHeaders().add("Content-Type", type + "; charset=utf-8");
		ex.getResponseHeaders().add("Cache-Control", "no-store");
		ex.getResponseHeaders().add("X-Content-Type-Options", "nosniff");
		String origin = Env.get("ALLOW_ORIGIN", "");
		if (!origin.isEmpty()) {
			ex.getResponseHeaders().add("Access-Control-Allow-Origin", origin);
			ex.getResponseHeaders().add("Access-Control-Allow-Headers", "authorization, content-type");
			ex.getResponseHeaders().add("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
		}
		byte[] bytes = body == null ? new byte[0] : body.getBytes(StandardCharsets.UTF_8);
		ex.sendResponseHeaders(code, bytes.length == 0 ? -1 : bytes.length);
		if (bytes.length > 0) {
			try (OutputStream out = ex.getResponseBody()) {
				out.write(bytes);
			}
		}
		return code;
	}

	private static Map<String, Object> err(String code, String message, String field) {
		return Json.map("error", Json.map("code", code, "message", message, "field", field));
	}
}
