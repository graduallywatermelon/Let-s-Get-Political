package lgp.ui;

import java.io.File;
import java.util.*;
import lgp.db.*;
import lgp.io.SessionLog;
import lgp.logic.*;
import lgp.logic.LgpExceptions.*;
import lgp.model.*;

public class DraftBench {

	private LgpCore core;
	private User me;

	public DraftBench(LgpCore core, User me) {
		this.core = core;
		this.me = me;
	}

	public void run() {
		Cli.clear();
		Cli.head("the draft bench");
		Cli.say("name it, draft it, preview it. your bill then sits on the board open for co-signature.");

		Cli.say("");
		Cli.say("step 1 - name it");
		String title = Cli.notBlank(" bill name (e.g. Community Fridge Networks Act) : ");

		Cli.say("");
		Cli.say("step 2 - draft it");
		String summary = Cli.notBlank(" plain language summary (40+ characters) : ");
		String operative = Cli.askBlock(" operative text. Put a blank line between clauses, or write Clause 1: etc.",
				"END");

		List<Clause> preview = LgpCore.splitClauses(operative);
		Cli.say("");
		Cli.say("live clause count: " + preview.size());
		if (preview.isEmpty()) {
			Cli.bad("no clauses found. Separate the paragraphs with a blank line.");
			return;
		}

		Cli.say("");
		Cli.say("step 3 - preview and table");
		showPreview(title, summary, preview);

		int mins = openFor();

		String go = Cli.ask(" table this bill? (y/N) : ");
		if (!go.equalsIgnoreCase("y")) {
			Cli.warn("not tabled. Nothing was written to the database.");
			return;
		}

		try {
			Bill b = core.tableBill(me, title, summary, operative, mins);
			Cli.good("tabled. Petition reference " + b.ref + " - open for co-signature");
			Cli.good(b.clauseCount() + " clause(s) recorded, division " + b.clockLine());
			File log = new File("out/session.log");
			SessionLog.appendLog(log, me.username + " tabled " + b.ref + " (" + b.clauseCount() + " clauses)");
		} catch (ValidationException e) {
			Cli.bad(e.getMessage());
		} catch (LgpError e) {
			Cli.bad("could not table it: " + e.getMessage());
		}
		Cli.pause();
	}

	private int openFor() {
		int def = 25;
		while (true) {
			String m = Cli.ask(" how long should this division stay open, e.g. 45, 3h, 2d (blank = "
					+ LgpCore.humanOpen(def) + ") : ");
			int mins = LgpCore.parseOpen(m, def);
			if (mins < 0) {
				Cli.bad("'" + m + "' is not a length of time. Try 45, 90, 3h or 2d");
				continue;
			}
			if (mins < LgpCore.MIN_OPEN_MINUTES || mins > LgpCore.MAX_OPEN_MINUTES) {
				Cli.bad("between " + LgpCore.humanOpen(LgpCore.MIN_OPEN_MINUTES) + " and "
						+ LgpCore.humanOpen(LgpCore.MAX_OPEN_MINUTES) + ", " + LgpCore.humanOpen(mins)
						+ " is not allowed");
				continue;
			}
			return mins;
		}
	}

	private void showPreview(String title, String summary, List<Clause> clauses) {
		Cli.rule('-', 78);
		System.out.println(" " + Cli.padR(title, 60) + " CITIZEN DRAFT");
		System.out.println(" proposed by " + me.label());
		Cli.rule('-', 78);
		for (String s : Cli.wrap(summary, 74)) {
			System.out.println(" " + s);
		}
		System.out.println("");
		int n = 1;
		for (Clause c : clauses) {
			System.out.println(" Clause " + n + " - " + c.heading);
			for (String s : Cli.wrap(c.text, 70)) {
				System.out.println("    " + s);
			}
			n++;
		}
		Cli.rule('-', 78);
		System.out.println(" clause count: " + clauses.size() + " | co-signatures at tabling: 1 (you)");
	}
}
