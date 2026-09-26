package lgp.thread;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Deque;
import java.util.List;
import lgp.logic.LgpCore;

public class DebatePulse extends Thread {

	private static final Deque<String> BOX = new ArrayDeque<String>();
	private static final Deque<String> FEED = new ArrayDeque<String>();
	private static final int CAPACITY = 6;
	private static final int FEED_KEPT = 40;

	private final LgpCore core;
	private final int everySeconds;
	private volatile boolean keepGoing = true;

	public DebatePulse(LgpCore core, String name, int everySeconds) {
		super(name);
		this.core = core;
		this.everySeconds = everySeconds;
		setDaemon(true);
		setPriority(Thread.MIN_PRIORITY + 2);
		core.workers.add(this);
	}

	public static void push(String notice) {
		synchronized (BOX) {
			while (BOX.size() >= CAPACITY) {
				try {
					BOX.wait(1500);
				} catch (InterruptedException e) {
					Thread.currentThread().interrupt();
					return;
				}
			}
			BOX.addLast(notice);
			BOX.notifyAll();
		}
	}

	public static String take() {
		synchronized (BOX) {
			while (BOX.isEmpty()) {
				try {
					BOX.wait(700);
				} catch (InterruptedException e) {
					Thread.currentThread().interrupt();
					return null;
				}
			}
			String s = BOX.removeFirst();
			BOX.notifyAll();
			return s;
		}
	}

	public static int queued() {
		synchronized (BOX) {
			return BOX.size();
		}
	}

	public static int capacity() {
		return CAPACITY;
	}

	private static void remember(String line) {
		synchronized (FEED) {
			FEED.addLast(line);
			while (FEED.size() > FEED_KEPT) {
				FEED.removeFirst();
			}
		}
	}

	public static List<String> feed() {
		synchronized (FEED) {
			List<String> out = new ArrayList<String>(FEED);
			Collections.reverse(out);
			return out;
		}
	}

	@Override
	public void run() {
		while (keepGoing) {
			try {
				Thread.sleep(everySeconds * 1000L);
			} catch (InterruptedException e) {
				System.out.println("[thread] " + getName() + " interrupted -> stopping");
				break;
			}
			try {
				String s = core.simulatePulse();
				if (s != null) {
					push(s);
				}
			} catch (Exception e) {
				System.out.println("[thread] pulse skipped: " + e.getMessage());
			}
		}
		System.out.println("[thread] " + getName() + " finished");
	}

	public void shutDown() {
		keepGoing = false;
		interrupt();
	}

	public static class Drain extends Thread {

		public Drain(LgpCore core, String name) {
			super(name);
			setDaemon(true);
			setPriority(Thread.MAX_PRIORITY - 2);
			core.workers.add(this);
		}

		@Override
		public void run() {
			while (!isInterrupted()) {
				String s = take();
				if (s != null) {
					remember(LgpCore.now() + "  " + s);
				}
			}
			System.out.println("[thread] " + getName() + " finished");
		}
	}
}
