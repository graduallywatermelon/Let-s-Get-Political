package lgp.api;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import com.sun.net.httpserver.HttpServer;

// one process, one address. once npm run build has made dist/, this hands the finished page out
// from the same port as /api, so nobody needs a second server to look at the site.
class Static {

	private final Path root;

	Static(String dir) {
		root = Paths.get(dir).toAbsolutePath().normalize();
	}

	boolean ready() {
		return Files.isRegularFile(root.resolve("index.html"));
	}

	void attach(HttpServer server, int port) throws IOException {
		server.createContext("/", ex -> serve(ex));
		System.out.println("the page is served from the same port: http://127.0.0.1:" + port + "/  (" + root + ")");
	}

	private void serve(com.sun.net.httpserver.HttpExchange ex) throws IOException {
		String path = ex.getRequestURI().getPath();
		Path file = pick(path);
		if (file == null) {
			byte[] none = "no built page here. run: npm run build".getBytes(StandardCharsets.UTF_8);
			ex.getResponseHeaders().set("Content-Type", "text/plain; charset=utf-8");
			ex.sendResponseHeaders(404, none.length);
			ex.getResponseBody().write(none);
			ex.close();
			return;
		}
		byte[] data = Files.readAllBytes(file);
		ex.getResponseHeaders().set("Content-Type", type(file.getFileName().toString()));
		// files under /assets/ carry a hash in their name and never change; index.html always gets re-checked
		ex.getResponseHeaders().set("Cache-Control",
				path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache");
		ex.sendResponseHeaders(200, data.length);
		ex.getResponseBody().write(data);
		ex.close();
	}

	// /bill/3 is a react route, not a folder, so anything missing on disk falls back to index.html
	private Path pick(String path) {
		String wanted = path.endsWith("/") ? path + "index.html" : path.substring(1);
		Path file = root.resolve(wanted).normalize();
		if (file.startsWith(root) && Files.isRegularFile(file)) {
			return file;
		}
		return ready() ? root.resolve("index.html") : null;
	}

	private static String type(String name) {
		int dot = name.lastIndexOf('.');
		String ext = dot < 0 ? "" : name.substring(dot + 1).toLowerCase();
		if ("html".equals(ext)) {
			return "text/html; charset=utf-8";
		}
		if ("js".equals(ext)) {
			return "text/javascript; charset=utf-8";
		}
		if ("css".equals(ext)) {
			return "text/css; charset=utf-8";
		}
		if ("json".equals(ext) || "map".equals(ext)) {
			return "application/json";
		}
		if ("svg".equals(ext)) {
			return "image/svg+xml";
		}
		if ("png".equals(ext)) {
			return "image/png";
		}
		if ("jpg".equals(ext) || "jpeg".equals(ext)) {
			return "image/jpeg";
		}
		if ("gif".equals(ext)) {
			return "image/gif";
		}
		if ("webp".equals(ext)) {
			return "image/webp";
		}
		if ("ico".equals(ext)) {
			return "image/x-icon";
		}
		if ("txt".equals(ext)) {
			return "text/plain; charset=utf-8";
		}
		if ("woff".equals(ext) || "woff2".equals(ext) || "ttf".equals(ext)) {
			return "font/" + ext;
		}
		return "application/octet-stream";
	}
}
