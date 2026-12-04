package lgp.api;

import java.util.ArrayList;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

public class Limiter {

	private static final long HOUR = 3600000L;
	private static final Map<String, ArrayList<Long>> HITS = new ConcurrentHashMap<String, ArrayList<Long>>();

	public static boolean tooOften(String key, int cap) {
		if (cap <= 0) {
			return false;
		}
		long now = System.currentTimeMillis();
		ArrayList<Long> at = HITS.get(key);
		if (at == null) {
			at = new ArrayList<Long>();
			ArrayList<Long> seen = HITS.putIfAbsent(key, at);
			if (seen != null) {
				at = seen;
			}
		}
		synchronized (at) {
			while (!at.isEmpty() && now - at.get(0) > HOUR) {
				at.remove(0);
			}
			if (at.size() >= cap) {
				return true;
			}
			at.add(now);
			return false;
		}
	}

	public static void reset() {
		HITS.clear();
	}
}
