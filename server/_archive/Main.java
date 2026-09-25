package lgp;

import java.io.File;
import java.util.*;
import lgp.db.*;
import lgp.io.DemoData;
import lgp.io.Env;
import lgp.io.SessionLog;
import lgp.logic.*;
import lgp.logic.LgpExceptions.*;
import lgp.model.*;
import lgp.thread.*;
import lgp.ui.*;

public class Main {

	public static LgpCore core = new LgpCore();
	public static User me = null;
	public static DivisionClock clock;
	public static DebatePulse pulse;
	public static DebatePulse.Drain drain;
	public static final File LOG = new File("out/session.log");

	public static void main(String[] args) {
		Env.load(".env");
		Cli.setup();
		new File("out").mkdirs();
		Cli.clear();
		banner();
		try {
			Db.connect();
			Cli.good("mysql is open: " + Env.where());
		} catch (LgpExceptions.DbDown e) {
			Cli.bad(e.getMessage());
			Cli.say(" fix: put your mysql password into .env (DB_PASS), keep the mysql-connector jar in lib\\");
			Cli.say(" and start the MySQL service, then run run.bat from this folder");
			return;
		}
		prepareData(false);
		startThreads();
		signIn();
		SessionLog.appendLog(LOG, "session started by " + me.username);
		menu();
		cleanup();
	}

	private static void banner() {
		System.out.println("LET'S GET POLITICAL  -  read the bill, take a side");
		System.out.println("console edition | demo data only, bill texts are paraphrased");
		System.out.println("");
	}

	private static void prepareData(boolean forceReset) {
		DemoData.seedUsers();
		if (forceReset || Env.resetOn() || BillStore.count() == 0) {
			if (forceReset) {
				DivisionStore.wipe();
				BillStore.wipe();
				LedgerStore.wipe();
				UserStore.wipe();
				DemoData.seedUsers();
			}
			Cli.say("");
			Cli.say(" seeding the board from the demo rows in lgp.io.DemoData (no csv files in this build)");
			final int[] made = new int[2];
			Thread t1 = new Thread(() -> {
				made[0] = DemoData.loadBills();
			}, "bill-loader");
			Thread t2 = new Thread(() -> {
				made[1] = DemoData.loadLedger();
			}, "ledger-loader");
			t1.start();
			t2.start();
			try {
				t1.join();
				t2.join();
			} catch (InterruptedException e) {
				Cli.warn("seed threads got interrupted, the board may be half built");
			}
			Cli.good("loaded " + made[0] + " bill(s) and " + made[1] + " ledger pair(s), loader threads joined");
			DemoData.seedActivity();
		}
	}

	private static void startThreads() {
		int tick = 1000;
		int every = 9;

		tick = Env.getInt("CLOCK_MS", 1000);
		every = Env.getInt("PULSE_SECONDS", 9);
		core.maxList = Env.getInt("MAX_LIST", 12);
		clock = new DivisionClock(core, "division-clock", tick);
		clock.start();
		pulse = new DebatePulse(core, "citizen-pulse", every);
		pulse.start();
		drain = new DebatePulse.Drain(core, "notice-drain");
		drain.start();
	}

	private static void signIn() {
		while (true) {
			System.out.println("");
			Cli.head("take your seat");
			Cli.menu("1  sign in", "2  register");
			int c = Cli.choice(" > ", 2);
			if (c == 1) {
				String u = Cli.notBlank(" username : ");
				User found = UserStore.byName(u);
				if (found == null) {
					Cli.bad("no citizen called " + u + " on the register. try option 2");
					continue;
				}
				me = found;
				Cli.good("welcome back " + found.label());
				return;
			} else {
				String u = Cli.notBlank(" pick a username (3+ chars) : ");
				if (u.length() < 3) {
					Cli.bad("too short");
					continue;
				}
				if (UserStore.byName(u) != null) {
					Cli.bad("that username is already on the register, someone beat you to it");
					continue;
				}
				String display = Cli.notBlank(" display name : ");
				String standing = Cli.ask(" standing (optional, e.g. Delegate for Portugal) : ");
				try {
					long id = UserStore.insert(u, display, standing, LgpCore.now(), false);
					me = UserStore.byId(id);
					Cli.good("registered citizen #" + id + ". You can vote, speak, amend and draft straight away.");
					SessionLog.appendLog(LOG, "new citizen registered: " + u);
					return;
				} catch (LgpError e) {
					Cli.bad("could not register: " + e.getMessage());
				}
			}
		}
	}

	private static void menu() {
		while (true) {
			Cli.clear();
			System.out.println("LET'S GET POLITICAL - " + me.label() + " (@" + me.username + ")");
			System.out.println(core.nextCloseLine());
			Cli.menu("1  the floor  (read, vote, argue, amend)", "2  draft a bill", "3  flip-flop ledger",
					"4  my desk", "5  tools", me.admin ? "6  admin" : null, "0  quit");
			int c = Cli.choice(" floor > ", me.admin ? 6 : 5);
			try {
				if (c == 0) {
					return;
				} else if (c == 1) {
					new BillsMenu(core, me).run();
				} else if (c == 2) {
					new DraftBench(core, me).run();
				} else if (c == 3) {
					new LedgerMenu(core, me).run();
				} else if (c == 4) {
					myDesk();
				} else if (c == 5) {
					tools();
				} else if (c == 6) {
					admin();
				}
			} catch (ValidationException | NotAllowedException ve) {
				Cli.bad(ve.getMessage());
				Cli.pause();
			} catch (DbDown de) {
				Cli.bad("database problem: " + de.getMessage());
				Cli.pause();
			} catch (LgpError le) {
				Cli.bad("error: " + le.getMessage());
				Cli.pause();
			} catch (Exception ex) {
				Cli.bad("unexpected: " + ex);
				ex.printStackTrace();
				Cli.pause();
			}
		}
	}

	private static void myDesk() {
		while (true) {
			Cli.clear();
			Cli.head("my desk");
			List<Vote> votes = DivisionStore.votesByUser(me.id);
			List<Comment> speeches = DivisionStore.commentsByUser(me.id);
			List<Amendment> ams = DivisionStore.amendmentsByUser(me.id);
			System.out.println(votes.size() + " votes | " + speeches.size() + " speeches | " + ams.size()
					+ " amendments");
			System.out.println("how I voted");
			if (votes.isEmpty()) {
				Cli.warn("you have not voted on anything yet");
			}
			int n = 1;
			for (Vote v : Cli.gtrim(votes, 8)) {
				Bill b = BillStore.byId(v.billId);
				System.out.println("  " + n++ + " " + Cli.padR(v.choice, 5) + " on "
						+ (b == null ? "?" : Cli.cut(b.ref + " " + b.title, 52)) + "  [" + v.castAt + "]");
			}
			System.out.println("");
			System.out.println("what I said");
			if (speeches.isEmpty()) {
				Cli.warn("you have not entered a debate yet");
			}
			n = 1;
			for (Comment c : Cli.gtrim(speeches, 6)) {
				System.out.println("  " + n++ + " as " + c.standing + " on " + targetLabel(c) + " : "
						+ Cli.cut(c.body, 56));
			}
			System.out.println("");
			System.out.println("my amendments");
			if (ams.isEmpty()) {
				Cli.warn("no amendments drafted by you");
			}
			n = 1;
			for (Amendment a : Cli.gtrim(ams, 6)) {
				Bill b = BillStore.byId(a.billId);
				System.out.println("  " + n++ + " #" + a.id + " on " + (b == null ? "?" : b.ref) + " - "
						+ Cli.cut(a.wording, 46) + " (seconded " + a.seconds + ")");
			}
			System.out.println("");
			Cli.menu("0  back");
			if (Cli.choice(" desk > ", 0) == 0) {
				return;
			}
		}
	}

	private static String targetLabel(Comment c) {
		if ("BILL".equalsIgnoreCase(c.targetType)) {
			Bill b = BillStore.byId(c.targetId);
			return b == null ? "(deleted bill)" : b.ref;
		}
		LedgerEntry e = LedgerStore.byId(c.targetId);
		return e == null ? "(deleted pair)" : e.ref;
	}

	private static void tools() {
		while (true) {
			Cli.clear();
			Cli.head("tools");
			Cli.menu("1  change my standing", "2  export the board to out/board_export.sql",
					"3  where the votes went", "4  background threads", "5  what the floor has been doing",
					"6  how this works", "0  back");
			int c = Cli.choice(" tools > ", 6);
			if (c == 0) {
				return;
			}
			if (c == 1) {
				String s = Cli.ask(" new standing (blank to clear) : ");
				UserStore.setStanding(me.id, s);
				me = UserStore.byId(me.id);
				Cli.good("you now speak as " + me.nameForDebate());
				Cli.pause();
			} else if (c == 2) {
				File f = new File("out/board_export.sql");
				core.exportBills(f);
				Cli.good("wrote " + f.getPath() + " (" + BillStore.count() + " bills)");
				Cli.pause();
			} else if (c == 3) {
				stats();
			} else if (c == 4) {
				Cli.clear();
				Cli.head("background threads");
				System.out.println(core.threadReport());
				Cli.pause();
			} else if (c == 5) {
				activityFeed();
			} else if (c == 6) {
				guide();
			}
		}
	}

	private static void stats() {
		Cli.clear();
		Cli.head("where the votes went");
		Map<String, int[]> stats = core.bodyStats();
		System.out.println(Cli.padR("ISSUING BODY", 22) + Cli.padL("AYE", 8) + Cli.padL("NAY", 8)
				+ Cli.padL("SPEECHES", 10));
		Cli.rule('-', 48);
		for (String name : stats.keySet()) {
			int[] row = stats.get(name);
			System.out.println(Cli.padR(Cli.cut(name, 21), 22) + Cli.padL(String.valueOf(row[0]), 8)
					+ Cli.padL(String.valueOf(row[1]), 8) + Cli.padL(String.valueOf(row[2]), 10));
		}
		List<String> bodies = new ArrayList<String>(stats.keySet());
		int[][] grid = new int[bodies.size()][3];
		for (Bill b : BillStore.all()) {
			int r = bodies.indexOf(b.issuer);
			int col = 2;
			if (b.statusOpen()) {
				col = 0;
			} else if (b.status.startsWith("PASSED")) {
				col = 1;
			}
			if (r >= 0) {
				grid[r][col]++;
			}
		}
		System.out.println("");
		System.out.println(Cli.padR("ISSUING BODY", 22) + Cli.padL("OPEN", 8) + Cli.padL("PASSED", 8)
				+ Cli.padL("CLOSED", 8));
		Cli.rule('-', 46);
		for (int i = 0; i < bodies.size(); i++) {
			System.out.println(Cli.padR(Cli.cut(bodies.get(i), 21), 22) + Cli.padL(String.valueOf(grid[i][0]), 8)
					+ Cli.padL(String.valueOf(grid[i][1]), 8) + Cli.padL(String.valueOf(grid[i][2]), 8));
		}
		System.out.println("");
		System.out.println(" total bills on the board: " + BillStore.count() + " | ledger pairs: " + LedgerStore.count()
				+ " | citizens: " + UserStore.count());
		Cli.pause();
	}

	private static void activityFeed() {
		Cli.clear();
		Cli.head("what the floor has been doing");
		List<String> feed = DebatePulse.feed();
		if (feed.isEmpty()) {
			Cli.warn("nothing has happened while you were reading");
			Cli.pause();
			return;
		}
		System.out.println("the background threads file these instead of shouting over your screen");
		Cli.pager(Cli.gtrim(feed, 40));
		Cli.pause();
	}

	private static void guide() {
		Cli.clear();
		Cli.head("how this works");
		String[] lines = { "read - the floor lists live legislation. open one for a plain language summary,",
				"  the clauses, and the text as it was tabled.",
				"vote - aye or nay, changeable while the division is open. the split you see is live.",
				"speak - post under a standing like Delegate for Portugal, or stay as a citizen.",
				"amend - amendments must read like drafting (delete / insert / substitute) and need",
				"  three seconders. you cannot second your own.",
				"draft - the bench turns your text into clauses and gives you a CB-2026-xxxx reference.",
				"check - the ledger holds then-vs-now pairs with two sources. three re-checks verify it.",
				"clock - divisions close on their own, even while you are reading another screen.",
				"quiet - nothing pops over your typing. what has happened is filed away, open tools and",
				"  pick what the floor has been doing to read the last few dozen actions." };
		for (String s : lines) {
			System.out.println("  " + s);
		}
		Cli.pause();
	}

	private static void admin() {
		while (true) {
			Cli.clear();
			Cli.head("floor admin");
			Cli.menu("1  run one simulated citizen action", "2  close every open division now",
					"3  wipe and re-seed demo data", "0  back");
			int c = Cli.choice(" admin > ", 3);
			if (c == 0) {
				return;
			}
			if (c == 1) {
				String s = core.simulatePulse();
				Cli.good(s == null ? "nothing to simulate, no open bills or not enough citizens" : s);
				Cli.pause();
			} else if (c == 2) {
				Db.upd("update bills set closes_at=? where status='OPEN'", System.currentTimeMillis() - 10);
				int closed = core.closeDueDivisions();
				Cli.warn(closed + " division(s) closed. Check the bill pages for the posted results.");
				Cli.pause();
			} else if (c == 3) {
				String sure = Cli.ask(" this deletes votes, comments, amendments, bills and ledger pairs. sure? (y/N) : ");
				if (sure.equalsIgnoreCase("y")) {
					prepareData(true);
					signIn();
					Cli.good("fresh demo board ready");
					Cli.pause();
					return;
				}
			}
		}
	}

	private static void cleanup() {
		System.out.println("");
		Cli.say(" closing down, interrupting the background threads ..");
		try {
			clock.shutDown();
			pulse.shutDown();
			drain.interrupt();
			clock.join(2000);
			pulse.join(2000);
			drain.join(1000);
		} catch (InterruptedException e) {
			System.out.println("join interrupted, moving on");
		}
		SessionLog.appendLog(LOG, "session ended by " + me.username + ", open bills left: "
				+ BillStore.openOnes().size());
		Db.close();
		System.out.println("");
		System.out.println(" session log written to out/session.log");
		System.out.println(" everything is also in the git repo, commit history shows who did what.");
		System.out.println(" bye citizen.");
	}
}
