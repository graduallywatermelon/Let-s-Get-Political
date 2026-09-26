package lgp.ui;

import java.io.File;
import java.util.*;
import java.util.stream.*;
import lgp.db.*;
import lgp.io.SessionLog;
import lgp.logic.*;
import lgp.logic.LgpExceptions.*;
import lgp.model.*;

public class LedgerMenu {

	private LgpCore core;
	private User me;
	private String statusFilter = "ALL";
	private String needle = "";

	public LedgerMenu(LgpCore core, User me) {
		this.core = core;
		this.me = me;
	}

	public void run() {
		while (true) {
			List<LedgerEntry> list = current();
			Cli.clear();
			Cli.head("the flip-flop ledger");
			long verified = list.stream().filter(e -> e.verified()).count();
			System.out.println("filter: " + statusFilter + (needle.isBlank() ? "" : " / \"" + needle + "\"")
					+ "  |  " + list.size() + " pairs, " + verified + " verified");
			System.out.println("");
			if (list.isEmpty()) {
				Cli.warn("nothing here with those filters");
			} else {
				int refW = 14;
				int perW = 20;
				int offW = 24;
				int recW = 9;
				System.out.println(Cli.padR("#", 3) + Cli.padR("REF", refW) + Cli.padR("PERSON", perW) + Cli.padR("OFFICE", offW)
						+ Cli.padR("RE-CHECKS", recW) + "STATUS");
				Cli.rule('-', 3 + refW + perW + offW + recW + 16);
				int n = 1;
				for (LedgerEntry e : list) {
					System.out.println(Cli.padR(String.valueOf(n), 3) + Cli.padR(Cli.cut(e.ref, refW), refW)
							+ Cli.padR(Cli.cut(e.person, perW - 1), perW) + Cli.padR(Cli.cut(e.office, offW - 1), offW)
							+ Cli.padR(String.valueOf(e.rechecks), recW)
							+ (e.verified() ? e.status : e.status));
					n++;
				}
			}
			System.out.println("");
			Cli.menu("1  open a pair", "2  verified only", "3  awaiting review only", "4  search",
					"5  clear filters", "6  propose a new pair", "0  back");
			int c = Cli.choice(" ledger > ", 6);
			try {
				if (c == 0) {
					return;
				} else if (c == 1) {
					if (list.isEmpty()) {
						Cli.bad("nothing listed");
						Cli.pause();
						continue;
					}
					int idx = Cli.choice(" pair number (0 back) : ", list.size());
					if (idx > 0) {
						open(list.get(idx - 1));
					}
				} else if (c == 2) {
					statusFilter = "verified";
				} else if (c == 3) {
					statusFilter = "awaiting review";
				} else if (c == 4) {
					needle = Cli.ask(" search : ");
				} else if (c == 5) {
					statusFilter = "ALL";
					needle = "";
				} else if (c == 6) {
					propose();
				}
			} catch (LgpError e) {
				Cli.bad(e.getMessage());
				Cli.pause();
			}
		}
	}

	private List<LedgerEntry> current() {
		List<LedgerEntry> src;
		if ("ALL".equals(statusFilter)) {
			src = LedgerStore.all();
		} else {
			src = LedgerStore.byStatus(statusFilter);
		}
		return core.grep(src, needle);
	}

	private void open(LedgerEntry entry) {
		while (true) {
			LedgerEntry e = LedgerStore.byId(entry.id);
			Cli.clear();
			Cli.head(e.ref + " - " + e.flipLine());
			System.out.println(" THEN - " + e.thenDate);
			for (String s : Cli.wrap("\"" + e.thenQuote + "\"", 72)) {
				System.out.println("   " + s);
			}
			System.out.println("   source: " + e.srcThen);
			System.out.println("");
			System.out.println(" NOW - " + e.nowDate);
			for (String s : Cli.wrap("\"" + e.nowQuote + "\"", 72)) {
				System.out.println("   " + s);
			}
			System.out.println("   source: " + e.srcNow);
			System.out.println("");
			System.out.println(" BETWEEN THE TWO");
			for (String s : Cli.wrap(e.context, 74)) {
				System.out.println("   " + s);
			}
			System.out.println("");
			System.out.println("status: " + e.status + "  |  re-checked " + e.rechecks + " times (3 makes it verified)");
			Cli.menu("1  i re-checked both sources", "2  undo my re-check", "3  debate this pair", "0  back");
			int c = Cli.choice(" pair > ", 3);
			try {
				if (c == 0) {
					return;
				} else if (c == 1) {
					int n = core.recheck(e.id, true);
					Cli.good("noted. this pair has now been re-checked " + n + " time(s)");
					SessionLog.appendLog(new File("out/session.log"), me.username + " re-checked " + e.ref);
					Cli.pause();
				} else if (c == 2) {
					int n = core.recheck(e.id, false);
					Cli.warn("re-check withdrawn, now " + n);
					Cli.pause();
				} else if (c == 3) {
					debate(e);
				}
			} catch (LgpError e2) {
				Cli.bad(e2.getMessage());
				Cli.pause();
			}
		}
	}

	private void debate(LedgerEntry e) {
		while (true) {
			Cli.clear();
			Cli.head("debate - " + e.ref);
			List<Comment> cs = core.debateOf(e);
			if (cs.isEmpty()) {
				Cli.warn("nobody has commented on this pair yet");
			}
			List<String> lines = new ArrayList<String>();
			for (Comment c : cs) {
				for (String s : Cli.wrap(c.render(), 76)) {
					lines.add(s);
				}
				lines.add("");
			}
			Cli.pager(lines);
			Cli.menu("1  post something", "0  back");
			int c = Cli.choice(" debate > ", 1);
			if (c == 0) {
				return;
			}
			BillsMenu.speakTo(core, me, e);
		}
	}

	private void propose() {
		Cli.clear();
		Cli.head("propose a new pair");
		Cli.say("you need: the person, the office, both quotes, both dates, two https links, one context paragraph");
		System.out.println("");
		LedgerEntry e = new LedgerEntry();
		e.person = Cli.notBlank(" who said it : ");
		e.office = Cli.notBlank(" which office or role at the time : ");
		e.thenQuote = Cli.notBlank(" the THEN quote (15+ chars) : ");
		e.thenDate = Cli.ask(" then date (2024-03-11 or 11 Mar 2024) : ");
		e.nowQuote = Cli.notBlank(" the NOW quote (15+ chars) : ");
		e.nowDate = Cli.ask(" now date : ");
		e.srcThen = Cli.notBlank(" https source for the then quote : ");
		e.srcNow = Cli.notBlank(" https source for the now quote : ");
		e.context = Cli.askBlock(" what happened between them (80+ chars). END when done :", "END");

		try {
			LedgerEntry saved = core.proposeLedger(me, e);
			Cli.good("submitted with reference " + saved.ref + " - status: " + saved.status);
			Cli.say("       it will turn verified once three separate citizens re-check both links.");
			SessionLog.appendLog(new File("out/session.log"),
					me.username + " proposed ledger pair " + saved.ref + " on " + e.person);
		} catch (ValidationException ve) {
			Cli.bad(ve.getMessage());
			Cli.warn("nothing was saved. the point of the checks is that the ledger is not a rumour board.");
		} catch (LgpError err) {
			Cli.bad("could not save: " + err.getMessage());
		}
		Cli.pause();
	}
}
