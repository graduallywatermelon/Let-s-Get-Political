package lgp.thread;

import lgp.logic.LgpCore;

public class DivisionClock extends Thread {

	private final LgpCore core;
	private final int tickMs;
	private volatile boolean keepGoing = true;
	private long ticks = 0;

	public DivisionClock(LgpCore core, String name, int tickMs) {
		super(name);
		this.core = core;
		this.tickMs = tickMs;
		setDaemon(true);
		setPriority(Thread.NORM_PRIORITY + 1);
		core.workers.add(this);
	}

	@Override
	public void run() {
		while (keepGoing) {
			try {
				Thread.sleep(tickMs);
			} catch (InterruptedException e) {
				System.out.println("[thread] " + getName() + " interrupted -> stopping");
				break;
			}
			ticks++;
			try {
				int closed = core.closeDueDivisions();
				if (closed > 0) {
					DebatePulse.push("THE FLOOR: " + closed + " division(s) hit the clock. Results posted on the bill page.");
				}
			} catch (Exception e) {
				System.out.println("[thread] clock problem: " + e.getMessage());
			}
		}
		System.out.println("[thread] " + getName() + " finished after " + ticks + " ticks");
	}

	public void shutDown() {
		keepGoing = false;
		interrupt();
	}
}
